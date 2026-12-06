// Virtualized list: only the rows in view exist in the DOM.
export class VList {
  constructor(host, rowH, renderRow) {
    this.host = host; this.rowH = rowH; this.renderRow = renderRow; this.data = [];
    host.classList.add('vlist');
    this.spacer = document.createElement('div'); this.spacer.className = 'vspacer';
    host.replaceChildren(this.spacer);
    this.pool = new Map();
    host.addEventListener('scroll', () => this.paint(), { passive: true });
    new ResizeObserver(() => this.paint()).observe(host);
  }
  set(data) {
    this.data = data;
    this.spacer.style.height = data.length * this.rowH + 'px';
    for (const el of this.pool.values()) el.remove();
    this.pool.clear();
    this.paint();
  }
  refresh() { for (const el of this.pool.values()) el.remove(); this.pool.clear(); this.paint(); }
  paint() {
    const top = this.host.scrollTop, h = this.host.clientHeight || 400;
    const a = Math.max(0, Math.floor(top / this.rowH) - 4), b = Math.min(this.data.length, Math.ceil((top + h) / this.rowH) + 4);
    for (const [k, el] of this.pool) if (k < a || k >= b) { el.remove(); this.pool.delete(k); }
    for (let k = a; k < b; k++) {
      if (this.pool.has(k)) continue;
      const el = this.renderRow(this.data[k], k);
      el.style.position = 'absolute'; el.style.top = k * this.rowH + 'px'; el.style.left = 0; el.style.right = 0; el.style.height = this.rowH + 'px';
      this.spacer.appendChild(el); this.pool.set(k, el);
    }
  }
}
