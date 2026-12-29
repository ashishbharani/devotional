/* Test-only protected local execution of the exact navigation assertions. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const sourcePath=new URL("./test_navigation.mjs",import.meta.url);
let source=readFileSync(sourcePath,"utf8");
const raw=Buffer.from(source),hash=createHash("sha1").update(Buffer.concat([Buffer.from("blob "+raw.length+"\0"),raw])).digest("hex");
assert.equal(hash,"14ceaa797ac251c8424331f0b5a7ab49f3ca1c76");
function replaceOne(oldValue,newValue){assert.equal(source.split(oldValue).length,2,"Exact fixture scope");source=source.replace(oldValue,newValue);}
const guard=String.raw`    let deniedPath=url.pathname;
    for(let i=0;i<3;i++){const next=decodeURIComponent(deniedPath);if(next===deniedPath)break;deniedPath=next;}
    const deniedMedia=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
    if(/%[0-9a-f]{2}/i.test(deniedPath)||deniedMedia.test(deniedPath)||/(?:^|[\s,;])(?:audio|video)\//i.test(req.headers.accept||"")||/^(?:audio|video|track|media)$/i.test(req.headers["sec-fetch-dest"]||"")){
      console.error("Blocked disallowed local request before file access");process.exitCode=1;return res.writeHead(403).end();
    }`;
replaceOne("    const url = new URL(req.url, 'http://localhost');","    const url = new URL(req.url, 'http://localhost');\n"+guard);
replaceOne("const browser = await chromium.launch(process.env.HDC_NAV_CHROME ? {executablePath: process.env.HDC_NAV_CHROME} : {});","const browser = await chromium.launch({...(process.env.HDC_NAV_CHROME ? {executablePath: process.env.HDC_NAV_CHROME} : {}),proxy:{server:'http://127.0.0.1:1',bypass:'127.0.0.1'}});");
const temp=new URL("./.native-pager-guarded-"+process.pid+".mjs",import.meta.url);
let created=false;
try{writeFileSync(temp,source,{flag:"wx"});created=true;const r=spawnSync(process.execPath,[fileURLToPath(temp)],{stdio:"inherit",env:process.env});assert.equal(r.status,0,"Exact navigation assertions with only media/provider transport safety guard");}
finally{if(created)unlinkSync(temp);}
