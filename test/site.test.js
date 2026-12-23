const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/)[1];

class Element {
  constructor() {
    this.value = '';
    this.textContent = '';
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.dataset = {};
    this.classes = new Set();
    this.classList = {
      toggle: (name, force) => {
        if (force) this.classes.add(name);
        else this.classes.delete(name);
      },
    };
  }

  addEventListener(event, callback) {
    this.listeners[event] = callback;
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  replaceChildren(...children) {
    this.children = children;
  }

  append(...children) {
    this.children.push(...children);
  }

  focus() {}
}

function createPage() {
  const elements = new Map();
  const getElement = (id) => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const filters = ['all', 'todo', 'done'].map((filter) => {
    const element = new Element();
    element.dataset.filter = filter;
    return element;
  });
  const store = new Map();
  const document = {
    getElementById: getElement,
    createElement: () => new Element(),
    querySelectorAll: (selector) => selector === '.filter' ? filters : [],
  };
  const window = {
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    },
  };

  vm.runInNewContext(inlineScript, { document, window, Date }, { filename: 'index.html' });
  return { elements, filters, store };
}

test('renders the demo data and supports adding, completing, filtering, and deleting wishes', () => {
  const { elements, filters, store } = createPage();
  const get = (id) => elements.get(id);
  const wishes = () => JSON.parse(store.get('couple-mini-wishes'));

  assert.equal(get('total-count').textContent, '4');
  assert.equal(get('completed-count').textContent, '1');
  assert.ok(Number(get('days-together').textContent) > 0);
  assert.equal(get('next-date').textContent.includes('.'), true);

  get('wish-input').value = '一起去看日出';
  get('add-form').listeners.submit({ preventDefault() {} });
  assert.equal(wishes()[0].title, '一起去看日出');
  assert.equal(get('wish-input').value, '');

  filters.find((filter) => filter.dataset.filter === 'todo').listeners.click();
  const firstWishRow = get('wish-list').children[0];
  assert.equal(firstWishRow.children[1].textContent, '一起去看日出');
  firstWishRow.children[0].listeners.click();
  assert.equal(wishes()[0].done, true);

  filters.find((filter) => filter.dataset.filter === 'done').listeners.click();
  const completedRow = get('wish-list').children[0];
  assert.equal(completedRow.children[1].textContent, '一起去看日出');
  completedRow.children[2].listeners.click();
  assert.equal(wishes().some((wish) => wish.title === '一起去看日出'), false);
  assert.equal(get('total-count').textContent, '4');
});

test('rejects a future relationship date without overwriting the saved date', () => {
  const { elements, store } = createPage();
  const dateInput = elements.get('start-date');
  const originalDate = store.get('couple-mini-start-date');

  dateInput.value = '2099-01-01';
  dateInput.listeners.change();

  assert.equal(store.get('couple-mini-start-date'), originalDate);
  assert.match(elements.get('status').textContent, /有效日期/);
});
