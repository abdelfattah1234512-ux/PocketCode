/**
 * Test-only reference solutions for all exercises in src/data/learningExercises.ts.
 * Never imported by the PocketCode application bundle.
 */
export const LEARNING_REFERENCE_SOLUTIONS: Record<
  string,
  { html: string; css: string; js: string }
> = {
  'html-1': {
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Welcome</title></head>
<body>
  <h1>PocketCode</h1>
  <p>Welcome to the offline mobile web code editor.</p>
</body>
</html>`,
    css: `body { font-family: system-ui, sans-serif; padding: 24px; }`,
    js: ``,
  },
  'html-2': {
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body>
  <h2>مهارات الويب</h2>
  <ul>
    <li>HTML</li>
    <li>CSS</li>
    <li>JavaScript</li>
  </ul>
</body>
</html>`,
    css: ``,
    js: ``,
  },
  'html-3': {
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body>
  <div class="card">
    <img src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20'></svg>" alt="PocketCode Logo" />
    <a href="https://example.com">Visit Example</a>
  </div>
</body>
</html>`,
    css: `img { width: 80px; height: 80px; display: block; }`,
    js: ``,
  },
  'html-4': {
    html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"></head>
<body>
  <form>
    <label for="email">Email</label>
    <input id="email" type="email" required />
    <button type="submit">Send</button>
  </form>
</body>
</html>`,
    css: ``,
    js: ``,
  },
  'css-1': {
    html: `<div class="box"><h1>Color Challenge</h1><p>Style this box</p></div>`,
    css: `.box { padding: 24px; color: #f8fafc; background-color: #0f172a; }
h1 { color: #f00; }`,
    js: ``,
  },
  'css-2': {
    html: `<div class="card">PocketCode Card</div>`,
    css: `.card {
  background: #1e293b;
  color: white;
  padding: 20px;
  border: 2px solid #38bdf8;
  border-radius: 12px;
}`,
    js: ``,
  },
  'css-3': {
    html: `<h1 class="title">Typographic Hero</h1>`,
    css: `.title {
  color: #0284c7;
  text-align: center;
  font-size: 28px;
  font-weight: 700;
}`,
    js: ``,
  },
  'css-4': {
    html: `<button class="cta-btn">ابدأ الآن</button>`,
    css: `.cta-btn {
  padding: 12px 24px;
  border-radius: 8px;
  cursor: pointer;
  border: none;
  background-color: #10b981;
  color: #ffffff;
}`,
    js: ``,
  },
  'flex-1': {
    html: `<div class="row"><div class="pill">One</div><div class="pill">Two</div><div class="pill">Three</div></div>`,
    css: `.row { display: flex; gap: 16px; background: #1e293b; padding: 16px; }
.pill { background: #38bdf8; padding: 10px 18px; }`,
    js: ``,
  },
  'flex-2': {
    html: `<div class="stage"><div class="badge">Centered!</div></div>`,
    css: `.stage { height: 300px; background: #0f172a; display: flex; justify-content: center; align-items: center; }
.badge { padding: 14px 24px; background: #38bdf8; }`,
    js: ``,
  },
  'flex-3': {
    html: `<nav class="navbar"><div class="brand">PocketCode</div><div class="links"><a href="#">Docs</a><a href="#">Learn</a></div></nav>`,
    css: `.navbar { background: #1e293b; color: white; padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; }`,
    js: ``,
  },
  'flex-4': {
    html: `<div class="cards"><div class="card">Card A</div><div class="card">Card B</div><div class="card">Card C</div></div>`,
    css: `.cards { display: flex; flex-wrap: wrap; gap: 12px; }
.card { min-width: 180px; flex: 1 1 180px; padding: 16px; background: #334155; color: white; }`,
    js: ``,
  },
  'grid-1': {
    html: `<div class="gallery"><div class="cell">1</div><div class="cell">2</div><div class="cell">3</div><div class="cell">4</div><div class="cell">5</div><div class="cell">6</div></div>`,
    css: `.gallery { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 16px; }`,
    js: ``,
  },
  'grid-2': {
    html: `<div class="hero"><div class="hero-box">Grid Center</div></div>`,
    css: `.hero { height: 240px; background: #1e293b; display: grid; place-items: center; }`,
    js: ``,
  },
  'grid-3': {
    html: `<div class="board"><div class="tile featured">Featured</div><div class="tile regular">Regular</div><div class="tile regular">Small 1</div><div class="tile regular">Small 2</div><div class="tile regular">Small 3</div></div>`,
    css: `.board { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.tile { background: #334155; padding: 18px; }
.featured { grid-column: span 2; }`,
    js: ``,
  },
  'grid-4': {
    html: `<div class="page"><header>Header</header><main>Main Content</main><footer>Footer</footer></div>`,
    css: `body { margin: 0; }
.page { display: grid; grid-template-rows: auto 1fr auto; min-height: 100vh; }
header, footer { background: #0f172a; padding: 12px; }
main { background: #1e293b; padding: 16px; }`,
    js: ``,
  },
  'js-1': {
    html: `<h2 id="greeting">Loading...</h2>`,
    css: ``,
    js: `document.getElementById('greeting').textContent = 'Hello PocketCode!';`,
  },
  'js-2': {
    html: `<div>Total: <strong id="total">0</strong></div>`,
    css: ``,
    js: `const prices = [40, 60, 50];
document.getElementById('total').textContent = String(prices.reduce((a, b) => a + b, 0));`,
  },
  'js-3': {
    html: `<ul id="items-list"></ul>`,
    css: ``,
    js: `const langs = ['HTML', 'CSS', 'JavaScript', 'React'];
const list = document.getElementById('items-list');
langs.forEach((lang) => {
  const li = document.createElement('li');
  li.textContent = lang;
  list.appendChild(li);
});`,
  },
  'js-4': {
    html: `<div id="status" class="badge">Offline</div>`,
    css: ``,
    js: `const isReady = true;
const statusEl = document.getElementById('status');
if (isReady) {
  statusEl.classList.add('active');
  statusEl.textContent = 'Active';
}`,
  },
  'dom-1': {
    html: `<div><span id="count">0</span><button id="inc-btn">+1</button></div>`,
    css: ``,
    js: `let count = 0;
const countEl = document.getElementById('count');
const incBtn = document.getElementById('inc-btn');
incBtn.addEventListener('click', () => {
  count++;
  countEl.textContent = String(count);
});`,
  },
  'dom-2': {
    html: `<div id="panel" class="panel"><button id="theme-btn">Toggle Dark</button></div>`,
    css: ``,
    js: `const panel = document.getElementById('panel');
const themeBtn = document.getElementById('theme-btn');
themeBtn.addEventListener('click', () => panel.classList.toggle('dark'));`,
  },
  'dom-3': {
    html: `<input id="name-input" type="text" /><p><span id="preview-name">...</span></p>`,
    css: ``,
    js: `const input = document.getElementById('name-input');
const preview = document.getElementById('preview-name');
input.addEventListener('input', (e) => {
  preview.textContent = e.target.value;
});`,
  },
  'dom-4': {
    html: `<div><input id="todo-input" type="text" /><button id="add-btn">Add Task</button><ul id="todo-list"></ul></div>`,
    css: ``,
    js: `const input = document.getElementById('todo-input');
const addBtn = document.getElementById('add-btn');
const list = document.getElementById('todo-list');
addBtn.addEventListener('click', () => {
  if (!input.value.trim()) return;
  const li = document.createElement('li');
  li.textContent = input.value;
  list.appendChild(li);
});`,
  },
};
