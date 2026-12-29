"""Tiny synthetic namespace witness. No build, external media, account or publication."""
import errno
import http.server
import ipaddress
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import threading
from urllib.request import ProxyHandler, build_opener

LO = {"lo"}
SAFE_PATH = "/usr/sbin:/usr/bin:/sbin:/bin"

def require(value, message):
    if not value:
        raise RuntimeError(message)

def ns(kind):
    return os.readlink("/proc/self/ns/" + kind)

def cmd(*args):
    return subprocess.check_output(args, text=True).strip()

def names_from_proc():
    lines = Path("/proc/self/net/dev").read_text().splitlines()
    require(len(lines) >= 3 and "|" in lines[0] and "|" in lines[1], "Invalid proc/net/dev")
    return {line.split(":",1)[0].strip() for line in lines[2:] if ":" in line}

def routes(family):
    entries = json.loads(cmd("ip", "-j", family, "route", "show", "table", "all"))
    require(isinstance(entries, list), "Invalid route table")
    for entry in entries:
        require(isinstance(entry, dict) and entry.get("dev") == "lo"
                and not any(key in entry for key in ("gateway","via","nexthops")),
                "Non-loopback or indirect route exists")
        dst = entry.get("dst")
        require(isinstance(dst,str) and dst != "default", "Unexpected default route")
        network = ipaddress.ip_network(dst, strict=False)
        local_multicast = (family == "-6" and str(network) == "ff00::/8"
                           and entry.get("type") == "multicast" and entry.get("table") == "local")
        require(network.is_loopback or local_multicast, "Non-loopback unicast destination route exists")
        if "prefsrc" in entry:
            require(ipaddress.ip_address(entry["prefsrc"]).is_loopback, "Non-loopback route source")
    return entries

def local_http():
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"namespace-local-only")
        def log_message(self, *_):
            pass
    with http.server.HTTPServer(("127.0.0.1", 0), Handler) as server:
        worker = threading.Thread(target=server.handle_request, daemon=True)
        worker.start()
        with build_opener(ProxyHandler({})).open(f"http://127.0.0.1:{server.server_port}/", timeout=3) as response:
            require(response.read() == b"namespace-local-only", "Local HTTP positive failed")
        worker.join(timeout=3)
        require(not worker.is_alive(), "Local server did not finish")

def negative(family,address,accepted):
    try:
        with socket.socket(family,socket.SOCK_STREAM) as connection:
            connection.settimeout(1)
            result = connection.connect_ex(address)
    except OSError as error:
        result = error.errno
    require(result in accepted, "Reserved-address no-route negative failed")
    return errno.errorcode.get(result, str(result))

def inner(mode, outside_net, outside_mnt, uid, mountpoint):
    require(mode in ("net-only","private-sysfs"), "Unexpected diagnostic mode")
    require(os.getuid() == int(uid) != 0, "Did not drop to original nonroot UID")
    status = Path("/proc/self/status").read_text()
    require(any(line.split()[1] == "0000000000000000" for line in status.splitlines() if line.startswith("CapEff:")),
            "Unexpected effective capabilities")
    net, mnt = ns("net"), ns("mnt")
    require(net != outside_net, "No isolated network namespace")
    require((mnt == outside_mnt) == (mode == "net-only"), "Unexpected mount namespace identity")
    require(cmd("readlink","/proc/self/ns/net") == net and cmd("readlink","/proc/self/ns/mnt") == mnt,
            "Child process namespace inheritance mismatch")
    direct = {name for _,name in socket.if_nameindex()}
    netlink = {entry["ifname"] for entry in json.loads(cmd("ip","-j","link","show"))}
    proc = names_from_proc()
    sysfs_old = set(os.listdir("/sys/class/net"))
    print(json.dumps({"mode":mode,"net":net,"mnt":mnt,"socket":sorted(direct),
                      "netlink":sorted(netlink),"proc":sorted(proc),"inherited_sysfs":sorted(sysfs_old)}), flush=True)
    # No connect or HTTP action until all independent kernel witnesses agree and every route table is safe.
    require(direct == netlink == proc == LO, "Actual kernel interfaces do not prove loopback-only")
    ipv4, ipv6 = routes("-4"), routes("-6")
    fresh = None
    if mode == "private-sysfs":
        require(mountpoint.startswith("/tmp/hdc-netns-sysfs-"), "Unexpected scratch sysfs path")
        fresh = set(os.listdir(Path(mountpoint)/"class/net"))
        require(fresh == LO, "Fresh private sysfs does not agree with kernel witnesses")
    local_http()
    # RFC documentation addresses only, after independently proving no nonloopback interface/routing.
    v4 = negative(socket.AF_INET,("192.0.2.1",80),{errno.ENETUNREACH,errno.EHOSTUNREACH})
    v6 = negative(socket.AF_INET6,("2001:db8::1",80),{errno.ENETUNREACH,errno.EHOSTUNREACH,errno.EAFNOSUPPORT,errno.EADDRNOTAVAIL})
    return {"mode":mode,"net":net,"mnt":mnt,"child_inherited":True,"nonroot_no_effective_caps":True,
            "socket":sorted(direct),"netlink":sorted(netlink),"proc":sorted(proc),
            "inherited_sysfs":sorted(sysfs_old),"fresh_sysfs":sorted(fresh) if fresh is not None else None,
            "ipv4_routes":ipv4,"ipv6_routes":ipv6,"local_http":True,"ipv4_negative":v4,"ipv6_negative":v6}

def outer():
    require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted",
            "Diagnostic is permitted only on an ephemeral standard GitHub-hosted runner")
    require(os.environ.get("RUNNER_OS") == "Linux" and os.getuid() != 0, "Unexpected runner")
    net, mnt = ns("net"), ns("mnt")
    outer_sysfs = sorted(os.listdir("/sys/class/net"))
    uid,gid = str(os.getuid()),str(os.getgid())
    path = str(Path(__file__).resolve())
    print(json.dumps({"outside_net":net,"outside_mnt":mnt,"outside_sysfs":outer_sysfs}),flush=True)
    net_script = r'''
set -euo pipefail
outer_net="$1"; outer_mnt="$2"; uid="$3"; gid="$4"; script="$5"
test "$(readlink /proc/self/ns/net)" != "$outer_net"
test "$(readlink /proc/self/ns/mnt)" = "$outer_mnt"
ip link set lo up
exec setpriv --reuid "$uid" --regid "$gid" --init-groups -- env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin /usr/bin/python3 "$script" net-only "$outer_net" "$outer_mnt" "$uid" -
'''
    mount_script = r'''
set -euo pipefail
outer_net="$1"; outer_mnt="$2"; uid="$3"; gid="$4"; script="$5"
test "$(readlink /proc/self/ns/net)" != "$outer_net"
test "$(readlink /proc/self/ns/mnt)" != "$outer_mnt"
# unshare --mount --propagation private has already made mounts private.
test "$(findmnt -n -o PROPAGATION -T /tmp)" = private
ip link set lo up
scratch="$(mktemp -d /tmp/hdc-netns-sysfs-XXXXXXXX)"
chmod 755 "$scratch"
mounted=0
cleanup() {
  if [[ "$mounted" == 1 ]]; then umount "$scratch"; fi
  rmdir "$scratch"
}
trap cleanup EXIT
test "$(findmnt -n -o PROPAGATION -T "$scratch")" = private
mount -t sysfs -o ro,nosuid,nodev,noexec sysfs "$scratch"
mounted=1
test "$(findmnt -n -o TARGET --mountpoint "$scratch")" = "$scratch"
test "$(findmnt -n -o FSTYPE --mountpoint "$scratch")" = sysfs
test "$(findmnt -n -o PROPAGATION --target "$scratch")" = private
options="$(findmnt -n -o OPTIONS --mountpoint "$scratch")"
[[ ",$options," != *",rw,"* ]]
for required in ro nosuid nodev noexec; do
  [[ ",$options," == *",$required,"* ]]
done
# The host /sys is never replaced. Fresh readonly mount is private scratch only.
setpriv --reuid "$uid" --regid "$gid" --init-groups -- env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin /usr/bin/python3 "$script" private-sysfs "$outer_net" "$outer_mnt" "$uid" "$scratch"
'''
    results=[]
    for mode, flags, script in (
        ("net-only",["--net"],net_script),
        ("private-sysfs",["--net","--mount","--propagation","private"],mount_script),
    ):
        result=subprocess.run(["sudo","-n","unshare",*flags,"--","/bin/bash","-euo","pipefail","-c",script,
                               "_",net,mnt,uid,gid,path], check=False, capture_output=True, text=True, timeout=30)
        print(result.stdout, end="", flush=True)
        if result.stderr:
            print(result.stderr, file=sys.stderr, end="", flush=True)
        require(result.returncode == 0, mode+" diagnostic failed; no fallback or further probes")
        record=json.loads(result.stdout.strip().splitlines()[-1])
        require(record["mode"] == mode, "Unexpected diagnostic receipt")
        results.append(record)
    require(ns("net") == net and ns("mnt") == mnt and sorted(os.listdir("/sys/class/net")) == outer_sysfs,
            "Original outer namespace or sysfs view changed")
    a,b=results
    reproduced=(a["inherited_sysfs"] == outer_sysfs and set(outer_sysfs) != LO
                and a["socket"] == a["netlink"] == a["proc"] == sorted(LO)
                and b["fresh_sysfs"] == sorted(LO))
    print(json.dumps({"diagnostic_only":True,"old_visibility_mismatch_reproduced":reproduced,
                      "private_readonly_sysfs_supported":True,"original_outer_unchanged":True,
                      "both_kernel_isolation_probes_passed":True}),flush=True)

if __name__ == "__main__":
    if len(sys.argv) == 1:
        outer()
    else:
        require(len(sys.argv) == 6, "Unexpected inner arguments")
        print(json.dumps(inner(*sys.argv[1:])),flush=True)
