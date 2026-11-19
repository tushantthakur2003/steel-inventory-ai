const res = await fetch("http://127.0.0.1:9222/json");
const tabs = await res.json();
const pageTab = tabs.find(t => t.type === "page" && t.url.includes("5173"));
if (!pageTab) {
  console.log("No page tab found on port 5173");
  process.exit(1);
}

const ws = new WebSocket(pageTab.webSocketDebuggerUrl);

function sendCmd(method, params = {}) {
  return new Promise((resolve) => {
    const id = Math.floor(Math.random() * 1000000);
    const handler = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id === id) {
        ws.removeEventListener("message", handler);
        resolve(msg.result);
      }
    };
    ws.addEventListener("message", handler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalInPage(expr) {
  const res = await sendCmd("Runtime.evaluate", {
    expression: expr,
    returnByValue: true,
    awaitPromise: true
  });
  if (res?.exceptionDetails) {
    console.error("Evaluation Exception:", res.exceptionDetails);
  }
  return res?.result?.value;
}

ws.onopen = async () => {
  ws.send(JSON.stringify({ id: 1, method: "Runtime.enable" }));
  ws.send(JSON.stringify({ id: 2, method: "Log.enable" }));

  console.log("--- 1. Testing Welcome Screen ---");
  let title = await evalInPage("document.querySelector('h1')?.innerText");
  console.log("Welcome Screen Title:", title);

  console.log("\n--- 2. Clicking 'Start Application' button ---");
  const clickStart = await evalInPage(`(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Start'));
    if (btn) { btn.click(); return 'Clicked Start'; }
    return 'Start button not found';
  })()`);
  console.log("Start button click result:", clickStart);

  await new Promise(r => setTimeout(r, 600));

  let pageTitle = await evalInPage("document.querySelector('.page-title')?.innerText");
  console.log("Dashboard Page Title:", pageTitle);
  let metrics = await evalInPage(`Array.from(document.querySelectorAll('.metric-card')).map(c => ({
    label: c.querySelector('.metric-label')?.innerText,
    value: c.querySelector('.metric-value')?.innerText
  }))`);
  console.log("Dashboard Metrics rendered:", metrics);

  console.log("\n--- 3. Testing Navigation to Inventory ---");
  await evalInPage(`(() => {
    const navBtn = Array.from(document.querySelectorAll('aside button')).find(b => b.innerText.includes('Inventory'));
    if (navBtn) navBtn.click();
  })()`);
  await new Promise(r => setTimeout(r, 400));
  pageTitle = await evalInPage("document.querySelector('.page-title')?.innerText");
  let rowCount = await evalInPage("document.querySelectorAll('.data-table tbody tr').length");
  console.log("Inventory Page Title:", pageTitle, "| Table rows:", rowCount);

  console.log("\n--- 4. Testing Navigation to Consumption ---");
  await evalInPage(`(() => {
    const navBtn = Array.from(document.querySelectorAll('aside button')).find(b => b.innerText.includes('Consumption'));
    if (navBtn) navBtn.click();
  })()`);
  await new Promise(r => setTimeout(r, 400));
  pageTitle = await evalInPage("document.querySelector('.page-title')?.innerText");
  rowCount = await evalInPage("document.querySelectorAll('.data-table tbody tr').length");
  console.log("Consumption Page Title:", pageTitle, "| Table rows:", rowCount);

  console.log("\n--- 5. Testing Navigation to Analytics ---");
  await evalInPage(`(() => {
    const navBtn = Array.from(document.querySelectorAll('aside button')).find(b => b.innerText.includes('Analytics'));
    if (navBtn) navBtn.click();
  })()`);
  await new Promise(r => setTimeout(r, 400));
  pageTitle = await evalInPage("document.querySelector('.page-title')?.innerText");
  metrics = await evalInPage(`Array.from(document.querySelectorAll('.metric-card')).map(c => ({
    label: c.querySelector('.metric-label')?.innerText,
    value: c.querySelector('.metric-value')?.innerText
  }))`);
  console.log("Analytics Page Title:", pageTitle, "| Metrics:", metrics);

  console.log("\n--- 6. Testing Upload Modal in Analytics ---");
  const openModal = await evalInPage(`(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Upload Historical Data'));
    if (btn) { btn.click(); return 'Clicked Upload'; }
    return 'Upload button not found';
  })()`);
  console.log("Upload button:", openModal);
  await new Promise(r => setTimeout(r, 300));
  const modalHeader = await evalInPage("document.querySelector('.modal-header h3')?.innerText");
  console.log("Upload Modal Header:", modalHeader);
  // Close modal
  await evalInPage("document.querySelector('.modal-close-btn')?.click()");

  console.log("\n--- 7. Testing Navigation to Reports ---");
  await evalInPage(`(() => {
    const navBtn = Array.from(document.querySelectorAll('aside button')).find(b => b.innerText.includes('Reports'));
    if (navBtn) navBtn.click();
  })()`);
  await new Promise(r => setTimeout(r, 400));
  pageTitle = await evalInPage("document.querySelector('.page-title')?.innerText");
  const reportCards = await evalInPage("document.querySelectorAll('.content-card, div[style*=\"border: 1px solid var(--grey-200)\"]').length");
  console.log("Reports Page Title:", pageTitle, "| Report entries found:", reportCards);

  console.log("\n--- 8. Testing Navigation to Alerts ---");
  await evalInPage(`(() => {
    const navBtn = Array.from(document.querySelectorAll('aside button')).find(b => b.innerText.includes('Alerts'));
    if (navBtn) navBtn.click();
  })()`);
  await new Promise(r => setTimeout(r, 400));
  pageTitle = await evalInPage("document.querySelector('.page-title')?.innerText");
  console.log("Alerts Page Title:", pageTitle);

  console.log("\n--- 9. Testing Navigation to Settings ---");
  await evalInPage(`(() => {
    const navBtn = Array.from(document.querySelectorAll('aside button')).find(b => b.innerText.includes('Settings'));
    if (navBtn) navBtn.click();
  })()`);
  await new Promise(r => setTimeout(r, 400));
  pageTitle = await evalInPage("document.querySelector('.page-title')?.innerText");
  console.log("Settings Page Title:", pageTitle);

  console.log("\n--- 10. Checking for any React Root empty / blank screen conditions ---");
  const rootChildren = await evalInPage("document.getElementById('root')?.children.length");
  console.log("Root element children count:", rootChildren);

  ws.close();
  process.exit(0);
};

ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.method === "Runtime.consoleAPICalled") {
    console.log("[CONSOLE]", msg.params.type, ...msg.params.args.map(a => a.value ?? a.description));
  } else if (msg.method === "Runtime.exceptionThrown") {
    console.error("[EXCEPTION THROWN IN BROWSER]:", msg.params.exceptionDetails?.text, msg.params.exceptionDetails?.exception?.description);
  }
};
