import assert from "node:assert/strict";

const configPattern="**/assets/panchang/location-search.json";
const widths=[320,1440];

async function exposeEphemerisSettings(target){
  const advanced=target.locator(".eph-advanced");
  if(!(await advanced.evaluate(element=>element.open)))await advanced.locator("summary").click();
}
async function exposePanchangSettings(target){
  const settings=target.locator("[data-hdc-panchang-settings]");
  if(await settings.count()&&!(await settings.evaluate(e=>e.open)))await settings.locator(":scope > summary").click();
}
async function disabledLookup(target,searchInput,label,base,requestCount,{real=true,message="Online lookup is disabled"}={}){
  const before=requestCount(),previous=await target.evaluate(async()=>({
    saved:localStorage.getItem("abp-panchang-settings-v1"),
    current:(await import("/devotional/assets/panchang/settings.mjs")).loadSettings().location,
  }));
  const configURL=new URL("assets/panchang/location-search.json",base).href;
  const configResponse=target.waitForResponse(response=>response.url()===configURL);
  await searchInput.fill("Unbundled synthetic location");
  await searchInput.press("Enter");
  const response=await configResponse;
  if(real){assert.equal(response.status(),200);assert.equal((await response.json()).enabled,false,label+" actual config");}
  await target.locator("[data-location-message]").filter({hasText:message}).waitFor();
  assert.equal(requestCount(),before,label+" no provider request");
  assert.equal(await target.locator("[data-location-results] button").count(),0);
  assert.deepEqual(await target.evaluate(async()=>({
    saved:localStorage.getItem("abp-panchang-settings-v1"),
    current:(await import("/devotional/assets/panchang/settings.mjs")).loadSettings().location,
  })),previous,label+" location unchanged");
  console.log("PASS disabled location boundary",label);
}
async function testDefaultLocation(browser,base,width,route){
  const context=await browser.newContext({viewport:{width,height:950},serviceWorkers:"block",reducedMotion:"reduce"});
  let requests=0;
  await context.route("https://nominatim.openstreetmap.org/**",route=>{requests++;return route.abort()});
  try{
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base+route);
    let input;
    if(route.startsWith("panchang/")){
      await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready");
      await exposePanchangSettings(page);input=page.locator("[data-panchang-location]");
    }else{
      await page.waitForFunction(()=>document.querySelector("[data-status]")?.textContent.startsWith("Calculation complete"));
      await exposeEphemerisSettings(page);input=page.locator("[name=city]");
    }
    const label=width+" "+route;
    await disabledLookup(page,input,label+" actual default",base,()=>requests);
    for(const [name,body,expected]of [
      ["missing enabled","{}","Online lookup is disabled"],["string true",'{"enabled":"true"}',"Online lookup is disabled"],
      ["null enabled",'{"enabled":null}',"Online lookup is disabled"],["null config","null","Online lookup is disabled"],
      ["malformed JSON","{","Search unavailable"]]){
      await page.route(configPattern,r=>r.fulfill({contentType:"application/json",body}));
      try{await disabledLookup(page,input,label+" "+name,base,()=>requests,{real:false,message:expected});}
      finally{await page.unroute(configPattern);}
    }
    assert.equal(requests,0);assert.deepEqual(errors,[]);
  }finally{await context.close();}
}
async function openNavigation(page,width){
  const living=await page.locator(".abp-navigation-shell--living").count()>0;
  const nav=page.locator("#abp-navigation");
  await page.waitForFunction(()=>document.querySelector("#abp-navigation")?.dataset.ready==="true");
  if(living||width<1200){
    const toggle=page.locator(".abp-menu-toggle:visible");
    assert.equal(await toggle.count(),1,"Exactly one actual drawer opener");
    assert.equal(await toggle.getAttribute("aria-controls"),"abp-navigation");
    assert.equal(await toggle.getAttribute("aria-expanded"),"false");
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"),"true");
    assert.equal(await nav.isVisible(),true);
    assert.equal(await nav.evaluate(e=>e.classList.contains("is-open")),true);
  }
  const section=nav.locator(".abp-navigation__section").first();
  await section.click();
  assert.equal(await section.getAttribute("aria-expanded"),"true");
}
async function assertLivingPanchangGateway(context,base,width){
  const page=await context.newPage();
  try{
    await page.goto(base+"tools/indian-ephemeris/");
    await page.waitForFunction(()=>document.querySelector("[data-status]")?.textContent.startsWith("Calculation complete"));
    const saved=await page.evaluate(()=>localStorage.getItem("abp-panchang-settings-v1"));
    assert.equal(JSON.parse(saved).location.id,"london");
    await openNavigation(page,width);
    const primary=page.locator("#abp-navigation").getByRole("link",{name:"Today’s Panchang",exact:true});
    assert.equal(await primary.evaluate(e=>e.href),base+"#panchang","Primary Living navigation uses approved animated room");
    assert.equal(await primary.getAttribute("data-hdc-gateway-canonical"),base+"panchang/");
    await primary.click();
    await page.waitForURL(base+"#panchang");
    const room=page.locator("#panchang[data-room=panchang]");await room.waitFor({state:"visible"});
    const cta=room.getByRole("link",{name:"Open today’s Panchang",exact:true});
    assert.equal(await cta.evaluate(e=>e.href),base+"panchang/");
    await cta.click();
    await page.waitForURL(u=>u.origin===new URL(base).origin&&u.pathname===new URL("panchang/",base).pathname);
    await page.waitForFunction(()=>document.querySelector("[data-panchang-view=full] [data-panchang-status]")?.dataset.state==="ready");
    assert.equal(await page.locator("[data-panchang-location]").inputValue(),"London, United Kingdom");
    assert.equal(await page.evaluate(()=>localStorage.getItem("abp-panchang-settings-v1")),saved);
    // The desktop rail is a distinct primary affordance, not the drawer.
    if(width>=1200){
      await page.goto(base+"tools/indian-ephemeris/");
      await page.waitForFunction(()=>document.querySelector("[data-status]")?.textContent.startsWith("Calculation complete"));
      const rail=page.locator('nav:is(.ll-primary-rail,.ll-mobile-rooms):visible');
      assert.equal(await rail.count(),1);
      const railPrimary=rail.locator('a[data-living-room="panchang"]');
      assert.equal(await railPrimary.count(),1);
      assert.equal(await railPrimary.evaluate(e=>e.href),base+"#panchang");
      assert.equal(await railPrimary.getAttribute("data-hdc-gateway-canonical"),base+"panchang/");
      assert.equal(await railPrimary.getAttribute("target"),"_self");
      await railPrimary.click();
      await page.waitForURL(base+"#panchang");
      const visibleRoom=page.locator("#panchang[data-room=panchang]");
      await visibleRoom.waitFor({state:"visible"});
      await visibleRoom.getByRole("link",{name:"Open today’s Panchang",exact:true}).click();
      await page.waitForURL(u=>u.origin===new URL(base).origin&&u.pathname===new URL("panchang/",base).pathname);
      await page.waitForFunction(()=>document.querySelector("[data-panchang-view=full] [data-panchang-status]")?.dataset.state==="ready");
      assert.equal(await page.locator("[data-panchang-location]").inputValue(),"London, United Kingdom");
      assert.equal(await page.evaluate(()=>localStorage.getItem("abp-panchang-settings-v1")),saved);
      console.log("PASS actual desktop primary Panchang rail and canonical app",width);
    }
    console.log("PASS Living primary animated room then canonical app and saved location",width);
  }finally{await page.close();}
}

export async function testLocationWorkflow(browser, base) {
  const failures=[];
  async function scope(label,fn){
    try{await fn();console.log("PASS independent location scope",label);}
    catch(error){failures.push({label,error:error.message});console.error("LOCATION_SCOPE_FAILED",label,error.message);}
  }
  for(const width of widths)for(const route of ["panchang/?date=2026-10-03","tools/indian-ephemeris/"])await scope("default "+width+" "+route,()=>testDefaultLocation(browser,base,width,route));
  for (const width of widths) await scope("positive and navigation "+width,async()=>{

    const context = await browser.newContext({ viewport: { width, height: 950 }, serviceWorkers: "block", reducedMotion: "reduce",
      permissions: ["geolocation"], geolocation: { latitude: 28.9845, longitude: 77.7064, accuracy: 20 } });
    try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let requests = 0;
    await context.route("https://nominatim.openstreetmap.org/**", async (route) => {
      requests++;
      const query = new URL(route.request().url()).searchParams;
      assert.equal(query.get("countrycodes"), "in");
      assert.equal(query.get("limit"), "6");
      if (query.get("q") === "Redirect test place") return route.fulfill({ status: 302, headers: { "Access-Control-Allow-Origin": "*", location: "https://location-sink.invalid/redirected" }, body: "" });
      if (query.get("q") === "Unavailable") return route.fulfill({ status: 429, body: "Busy" });
      await route.fulfill({ contentType: "application/json", body: JSON.stringify([
        { osm_id: 1, osm_type: "relation", display_name: "Vrindavan, Mathura, Uttar Pradesh, India", lat: "27.58", lon: "77.7", address: { country_code: "in" } },
        { osm_id: 2, osm_type: "node", display_name: "Vrindavan, another district, India", lat: "26", lon: "78", address: { country_code: "in" } },
        { osm_id: 3, display_name: "Outside India", lat: "10", lon: "20", address: { country_code: "us" } },
      ]) });
    });
    await page.goto(base + "panchang/?date=2026-10-03");
    const ready = () => page.waitForFunction(() => document.querySelector("[data-panchang-status]")?.dataset.state === "ready");
    await ready();
    const settings = page.locator("[data-hdc-panchang-settings] > summary");
    if (await settings.count()) await settings.click();
    const input = page.locator("[data-panchang-location]");
    const configPattern = "**/assets/panchang/location-search.json";
    // Existing positive tests use only explicit synthetic config and mock provider.
    const approvedConfig = { enabled: true, endpoint: "https://nominatim.openstreetmap.org/search", attribution: "© OpenStreetMap contributors", attributionUrl: "https://www.openstreetmap.org/copyright" };
    let fixtureConfig = approvedConfig;
    await page.route(configPattern, route => route.fulfill({ contentType: "application/json", body: JSON.stringify(fixtureConfig) }));
    if (width === widths[0]) {
      let unexpectedRequests = 0;
      page.on("request", request => { if (new URL(request.url()).hostname === "location-sink.invalid") unexpectedRequests++; });
      await context.route("https://location-sink.invalid/**", route => route.abort());
      const before = await page.evaluate(() => localStorage.getItem("abp-panchang-settings-v1"));
      const unavailable = () => page.waitForFunction(() => document.querySelector("[data-location-message]")?.textContent.startsWith("Search unavailable or timed out."));
      let caseNumber = 0;
      for (const endpoint of ["https://location-sink.invalid/search", "https://nominatim.openstreetmap.org/not-search",
        "https://nominatim.openstreetmap.org/search?unexpected=1", "https://nominatim.openstreetmap.org/search#unexpected",
        "https://user:pass@nominatim.openstreetmap.org/search"]) {
        fixtureConfig = { ...approvedConfig, endpoint };
        await input.fill("Synthetic place fixture " + ++caseNumber);
        await input.press("Enter");
        await unavailable();
        assert.equal(requests, 0, "misconfigured endpoint must not reach Nominatim");
        assert.equal(unexpectedRequests, 0, "typed query must not reach an unapproved destination");
      }
      fixtureConfig = approvedConfig;
      await input.fill("Redirect test place");
      await input.press("Enter");
      await unavailable();
      assert.equal(requests, 1, "only the initial authorized mocked provider request is permitted");
      assert.equal(unexpectedRequests, 0, "provider redirect must not be followed");
      assert.equal(await page.evaluate(() => localStorage.getItem("abp-panchang-settings-v1")), before, "failed lookup must not change saved location");
      assert.equal(await page.locator("[data-location-results] button").count(), 0);
      console.log("PASS exact online location destination and redirect boundary; no unapproved request");
      requests = 0;
    }
    await input.fill("No");
    await input.press("Enter");
    assert.match(await page.locator("[data-location-message]").innerText(), /at least 3/);
    assert.equal(requests, 0, "short queries never call the provider");
    await input.fill("Vrindavan");
    await page.waitForTimeout(800);
    assert.equal(requests, 0, "typing never calls the provider");
    await input.press("Enter");
    await page.locator("[data-location-results] button").first().waitFor();
    assert.equal(await page.locator("[data-location-results] button").count(), 2, "ambiguous Indian matches shown, foreign results rejected");
    assert.equal(await page.evaluate(async () => (await import('/devotional/assets/panchang/settings.mjs')).loadSettings().location.id), "delhi", "search does not silently select");
    await page.locator("[data-location-results] button").first().click();
    await ready();
    assert.match(await page.locator("[data-location-message]").innerText(), /Elevation unknown/);
    await input.fill("Cancelled search");
    await page.locator("[data-location-search]").click();
    await input.fill("Vrindavan, Mathura, Uttar Pradesh, India");
    await page.waitForTimeout(900);
    assert.equal(requests, 1, "editing aborts delayed stale searches before network access");
    assert.equal(await page.locator("[data-location-results] button").count(), 0);
    assert.match(await page.locator("[data-panchang-field=location]").innerText(), /Vrindavan/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("abp-panchang-settings-v1")));
    assert.equal(saved.location.altitudeKnown, false);
    assert.equal(saved.location.altitude, 0);
    assert.equal(saved.location.timezoneOffset, 330);
    await input.fill("Vrindavan");
    await page.locator("[data-location-search]").click();
    await page.locator("[data-location-results] button").first().waitFor();
    assert.equal(requests, 1, "successful searches are session cached");
    await page.locator("[data-location-results] button").first().click();
    await ready();
    // Render a second live consumer, without navigation, to test same-document
    // sharing of device/manual coordinates that must never enter localStorage.
    await page.evaluate(async () => {
      const style = document.createElement("link"); style.rel = "stylesheet"; style.href = "/devotional/stylesheets/ephemeris.css";
      document.head.append(style);
      await new Promise((resolve, reject) => { style.onload = resolve; style.onerror = reject; });
      const root = document.createElement("div"); root.id = "location-test-ephemeris"; document.querySelector(".md-content__inner").append(root);
      (await import('/devotional/assets/ephemeris/ephemeris-app.mjs')).initializeEphemeris(root);
    });
    const eph = page.locator("#location-test-ephemeris");
    const ephReady = () => page.waitForFunction(() => document.querySelector("#location-test-ephemeris [data-status]")?.textContent.startsWith("Calculation complete"));
    await ephReady();
    await eph.locator(".eph-advanced > summary").click();
    assert.ok(await eph.locator(".eph-location").isVisible(), "Location has a dedicated visible section");
    assert.match(await eph.locator("[data-observer-note]").innerText(), /Earth-centred/);
    assert.equal(await eph.locator("[name=latitude]").inputValue(), "27.58");
    assert.equal(await eph.locator("[name=altitude]").inputValue(), "");
    await eph.locator("[name=showLagna]").check();
    await eph.locator("[name=observerMode]").selectOption("topocentric");
    // Exercise real GeolocationCoordinates, not just enumerable object mocks.
    await eph.locator("[data-location]").click();
    await ephReady(); await ready();
    assert.equal(await eph.locator("[name=latitude]").inputValue(), "28.9845");
    assert.equal(await eph.locator("[name=longitude]").inputValue(), "77.7064");
    assert.equal(await input.inputValue(), "Current location (session only)");
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("abp-panchang-settings-v1"))), saved);
    await eph.locator("[data-reset]").click();
    await ephReady(); await ready();
    assert.match(await eph.locator("[name=city]").inputValue(), /Vrindavan/);
    assert.equal(await eph.locator("[name=observerMode]").inputValue(), "geocentric");
    assert.equal(await eph.locator("[name=showLagna]").isEnabled(), true);
    await eph.locator("[name=showLagna]").check();
    await eph.locator("[name=observerMode]").selectOption("topocentric");
    await page.evaluate(() => {
      navigator.geolocation.getCurrentPosition = (success, _, options) => {
        window.testGeoOptions = options;
        success({ coords: { latitude: 28.98, longitude: 77.71, altitude: null, accuracy: 7 } });
      };
    });
    await eph.locator("[data-location]").click();
    await ephReady(); await ready();
    assert.equal(await page.evaluate(() => window.testGeoOptions.enableHighAccuracy), true);
    assert.equal(await input.inputValue(), "Current location (session only)");
    assert.equal(await eph.locator("[name=altitude]").inputValue(), "");
    assert.match(await eph.locator("[data-lagna]").innerText(), /28.98/);
    assert.match(await eph.locator("[data-location-status]").innerText(), /accuracy ±7 m/);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("abp-panchang-settings-v1"))), saved, "GPS never overwrites saved city");
    for (const code of [1, 2, 3]) {
      await page.evaluate((code) => { navigator.geolocation.getCurrentPosition = (_, failure) => failure({ code }); }, code);
      await eph.locator("[data-location]").click();
      assert.match(await eph.locator("[data-location-message]").innerText(), /previous location has been kept/);
      assert.equal(await eph.locator("[name=latitude]").inputValue(), "28.98");
    }
    await eph.locator("[name=latitude]").fill("29");
    await eph.locator("[name=latitude]").dispatchEvent("change");
    await eph.locator("[data-location-manual]").click();
    await ephReady(); await ready();
    assert.equal(await input.inputValue(), "Manual location");
    assert.equal(await page.evaluate(() => document.querySelector('[data-location-latitude]').value), "29");
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("abp-panchang-settings-v1"))), saved);
    assert.match(await eph.locator("[data-observer-note]").innerText(), /actively used/);
    await eph.locator("[data-mode=date]").click();
    await eph.locator("[name=date]").fill("2026-10-03");
    await eph.locator("[name=time]").fill("12:00:00");
    await eph.locator("[data-calculate]").click(); await ephReady();
    await eph.locator("[data-share]").click();
    assert.match(await eph.locator("[data-status]").innerText(), /Check Include coordinates/);
    await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.locationTestShare = text; }; });
    await eph.locator("[data-share-location]").check();
    await eph.locator("[data-share]").click();
    const share = await page.evaluate(() => window.locationTestShare);
    assert.equal(new URL(share).searchParams.get("lat"), "29");
    const resultBeforeShare = await eph.locator("[data-lagna]").innerText();
    const shared = await context.newPage();
    // This test embeds Ephemeris on a Panchang document; reproduce the same
    // query on the real Ephemeris route, as a normal share recipient would.
    await shared.goto(base + "tools/indian-ephemeris/" + new URL(share).search);
    await shared.waitForFunction(() => document.querySelector("[data-status]")?.textContent.startsWith("Calculation complete"));
    assert.equal(await shared.locator("[name=city]").inputValue(), "Shared manual location");
    assert.equal(await shared.locator("[name=latitude]").inputValue(), "29");
    assert.equal(await shared.locator("[data-lagna]").innerText().then((text) => text.split("absolute ")[1]), resultBeforeShare.split("absolute ")[1], "shared URL reproduces Lagna and houses");
    assert.deepEqual(await shared.evaluate(() => JSON.parse(localStorage.getItem("abp-panchang-settings-v1"))), saved);
    await shared.close();
    await eph.locator("[name=latitude]").fill("91");
    assert.equal(await eph.locator("[data-results]").isVisible(), false, "invalid edits immediately hide old results");
    await eph.locator("[data-calculate]").click();
    assert.equal(await eph.locator("[data-results]").isVisible(), false);
    await eph.locator("[data-reset]").click(); await ephReady(); await ready();
    assert.match(await input.inputValue(), /Vrindavan/);
    await eph.locator("[name=city]").fill("  Meerut   UP  ");
    await eph.locator("[name=city]").press("Enter");
    await ephReady(); await ready();
    assert.equal(await eph.locator("[name=latitude]").inputValue(), "28.9845");
    assert.equal(await eph.locator("[name=timezone]").inputValue(), "Asia/Kolkata");
    // A delayed GPS callback must not undo a later explicit preset selection.
    await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (success) => { window.lateGPS = success; }; });
    await eph.locator("[data-location]").click();
    await eph.locator("[name=city]").fill("Mumbai, Maharashtra");
    await eph.locator("[name=city]").press("Enter");
    await ephReady(); await ready();
    await page.evaluate(() => window.lateGPS({ coords: { latitude: 1, longitude: 2, altitude: 3, accuracy: 10 } }));
    assert.equal(await eph.locator("[name=latitude]").inputValue(), "19.076");
    await input.fill("Unavailable");
    await page.locator("[data-panchang-view] [data-location-search]").click();
    await page.locator("[data-panchang-view] [data-location-message]").filter({ hasText: "service is busy" }).waitFor();
    assert.equal(await eph.locator("[name=city]").inputValue(), "Mumbai, Maharashtra");
    await eph.locator("[name=city]").fill("London"); await eph.locator("[name=city]").press("Enter");
    await ephReady(); await ready();
    assert.equal(await eph.locator("[name=timezone]").inputValue(), "Europe/London");
    assert.equal(await eph.locator("[name=latitude]").inputValue(), "51.50853");
    await eph.locator("[data-reset]").click(); await ephReady();
    assert.equal(await eph.locator("[name=city]").inputValue(), "London, United Kingdom");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "location UI remains responsive");
    assert.deepEqual(errors, []);
    if (process.env.PANCHANG_SCREENSHOTS) await eph.screenshot({ path: `${process.env.PANCHANG_SCREENSHOTS}/location-complete-${width}.png` });
    await page.reload(); await ready();
    assert.equal(await input.inputValue(), "London, United Kingdom", "saved preset restored on reload, no device persistence");
    await page.goto(base + "tools/indian-ephemeris/");
    await page.waitForFunction(() => document.querySelector("[data-status]")?.textContent.startsWith("Calculation complete"));
    await page.locator("[data-location]").click();
    await page.waitForFunction(() => document.querySelector("[name=city]")?.value === "Current location (session only)" && !document.querySelector("[name=city]").disabled);
    const living=await page.locator(".abp-navigation-shell--living").count()>0;
    const startTime=await page.evaluate(()=>performance.timeOrigin);
    await page.evaluate(() => { window.locationInstantMarker = true; });
    const exactRoute=path=>page.waitForURL(u=>u.origin===new URL(base).origin&&u.pathname===new URL(path,base).pathname);
    const sameDocument=async()=>{assert.equal(await page.evaluate(()=>window.locationInstantMarker),true,"Material navigation did not reload the document");assert.equal(await page.evaluate(()=>performance.timeOrigin),startTime);};
    const savedLondon=async()=>assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("abp-panchang-settings-v1")).location.id),"london");
    const converterReady=async()=>{await exactRoute("date-converter/");await page.waitForFunction(()=>document.querySelector("[data-panchang-view=converter]")?.dataset.panchangReady==="ready"&&document.querySelector("[data-panchang-view=converter] [data-panchang-location]")?.value==="Current location (session only)");await sameDocument();await savedLondon();};
    const dailyReady=async()=>{await exactRoute("panchang/");await ready();await sameDocument();assert.equal(await input.inputValue(),"Current location (session only)");await savedLondon();};
    const ephemerisReady=async()=>{await exactRoute("tools/indian-ephemeris/");await page.waitForFunction(()=>document.querySelector("[name=city]")?.value==="Current location (session only)"&&!document.querySelector("[name=city]").disabled);await sameDocument();await savedLondon();};
    await openNavigation(page,width);
    if(living){
      const primary=page.locator("#abp-navigation").getByRole("link",{name:"Today’s Panchang",exact:true});
      assert.equal(await primary.evaluate(e=>e.href),base+"#panchang","Do not bypass approved room-first navigation");
      await page.locator("#abp-navigation").getByRole("link",{name:"Date Converter",exact:true}).click();
      await converterReady();
      const daily=page.locator('[data-panchang-view=converter] [data-panchang-route="panchang"]');
      assert.equal(await daily.evaluate(e=>new URL(e.href).pathname),new URL("panchang/",base).pathname,"Actual contextual date link stays canonical");
      await daily.click();
    }else{
      await page.locator("#abp-navigation").getByRole("link", { name: "Today’s Panchang", exact: true }).click();
    }
    await dailyReady();
    await page.goBack();
    if(living){await converterReady();await page.goBack();}
    await ephemerisReady();
    await page.goForward();
    if(living){await converterReady();await page.goForward();}
    await dailyReady();
    await page.goBack();
    if(living){await converterReady();await page.goBack();}
    await ephemerisReady();
    console.log("PASS actual retained temporary location and Back/Forward",width,living?"Living contextual links":"base direct menu");
    await page.locator("[data-reset]").click();
    await page.waitForFunction(() => document.querySelector("[name=city]")?.value === "London, United Kingdom" && !document.querySelector("[name=city]").disabled);
    if (process.env.PANCHANG_SCREENSHOTS) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: `${process.env.PANCHANG_SCREENSHOTS}/location-complete-${width}.png`, fullPage: true });
    }
    assert.deepEqual(errors, []);
    await page.unroute(configPattern);
    await exposeEphemerisSettings(page);
    await disabledLookup(page,page.locator("[name=city]"),"actual Ephemeris disabled with retained saved preset",base,()=>requests);
    console.log(`PASS location workflow ${width}px: explicit search, ambiguity, offline cache, unknown elevation, GPS automatic Lagna/topocentric recalculation, manual sync, error retention, stale GPS, privacy`);
    }finally{await context.close();}
  });
  // Independently exercise the real animated-room handoff even when the
  // retained-document scenario fails. Default/POSITIVE scopes above stand.
  for(const width of widths)await scope("primary navigation "+width,async()=>{
    const context=await browser.newContext({viewport:{width,height:950},serviceWorkers:"block",reducedMotion:"reduce"});
    let provider=0;await context.route("https://nominatim.openstreetmap.org/**",r=>{provider++;return r.abort()});
    try{
      const page=await context.newPage();
      await page.goto(base+"tools/indian-ephemeris/");
      await page.waitForFunction(()=>document.querySelector("[data-status]")?.textContent.startsWith("Calculation complete"));
      const living=await page.locator(".abp-navigation-shell--living").count()>0;
      if(living){
        await exposeEphemerisSettings(page);await page.locator("[name=city]").fill("London");await page.locator("[name=city]").press("Enter");
        await page.waitForFunction(()=>document.querySelector("[name=city]")?.value==="London, United Kingdom"&&!document.querySelector("[name=city]").disabled);
        await assertLivingPanchangGateway(context,base,width);
      }else{
        await openNavigation(page,width);
        const primary=page.locator("#abp-navigation").getByRole("link",{name:"Today’s Panchang",exact:true});assert.equal(await primary.evaluate(e=>e.href),base+"panchang/");
        await primary.click();
        await page.waitForURL(u=>u.pathname===new URL("panchang/",base).pathname);
        await page.waitForFunction(()=>document.querySelector("[data-panchang-view=full] [data-panchang-status]")?.dataset.state==="ready");
      }
      assert.equal(provider,0);
    }finally{await context.close();}
  });
  assert.deepEqual(failures,[],"All independent location workflow scopes must pass");
}
