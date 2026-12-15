// Keeps session history in a small JSON file so receipts survive a backend restart.
const fs = require('fs');
const path = require('path');

class JsonStore {
  constructor(file) {
    this.file = file;
  }

  load() {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      return [];
    }
  }

  save(items) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(items, null, 2));
    fs.renameSync(tmp, this.file);
  }
}

class MemoryStore {
  constructor() {
    this.items = [];
  }
  load() {
    return this.items;
  }
  save(items) {
    this.items = JSON.parse(JSON.stringify(items));
  }
}

module.exports = { JsonStore, MemoryStore };
