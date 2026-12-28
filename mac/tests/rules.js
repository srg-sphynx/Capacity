class MessageChannel { constructor() { this.port1 = {}; this.port2 = { postMessage: () => Promise.resolve().then(() => this.port1.onmessage()) }; } }
document.getElementById = id => CAP.MODES[id.slice(2)] ? {} : null; CAP.testQuiet = true;
const RUN = seeds => { CAP.R.quality('low'); CAP.runTests(seeds).then(r => console.log(JSON.stringify({ pass: r.pass, fail: r.fail, bad: r.bad })), e => console.log('TEST CRASH ' + e + e.stack)); };
