const { Plugin, FileView, Menu, Modal, Notice, setIcon } = require('obsidian');
const type = 'application-tracker-table', trackerPath = 'Tracker_Application.jobs';
const states = [
    '待筛选',
    'Saved',
    'Applied',
    'OA',
    'Interview',
    'Rejected',
    'Offer',
    'Closed'
];
const views = [
    'All Jobs',
    'AIE',
    'MLE',
    'Status Board',
    'Saved',
    'Submitted',
    'This Week'
];
const cols = {
    company: [
        'Company',
        270,
        'building-2'
    ],
    role: [
        'Position ↗',
        315,
        'link'
    ],
    location: [
        'Location',
        100,
        'align-left'
    ],
    appliedOn: [
        'Date Applied',
        142,
        'calendar'
    ],
    applicationStatus: [
        'Application Status',
        175,
        'list-filter'
    ],
    followUp: [
        'Notes & Follow-up',
        260,
        'align-left'
    ],
    jobTrack: [
        'Track',
        100,
        'layers'
    ]
};
function parse(raw) {
    const data = JSON.parse(raw);
    if (data.version !== 1 || !Array.isArray(data.rows) || data.rows.some((r)=>!r.id || !states.includes(r.applicationStatus) || ![
            'AIE',
            'MLE'
        ].includes(r.jobTrack) || !Array.isArray(r.sources) || [
            ...Object.keys(cols),
            'jobUrl',
            'jd',
            'id'
        ].some((k)=>typeof r[k] !== 'string')) || new Set(data.rows.map((r)=>r.id)).size !== data.rows.length) throw Error('Invalid .jobs data');
    return data;
}
function week(now = new Date()) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    date.setDate(date.getDate() - (date.getDay() + 6) % 7);
    const day = ()=>[
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, '0'),
            String(date.getDate()).padStart(2, '0')
        ].join('-');
    const start = day();
    date.setDate(date.getDate() + 6);
    return [
        start,
        day()
    ];
}
function query(rows, view, q, filter, sort, dir) {
    const [a, b] = week();
    return rows.filter((r)=>(!filter || filter === r.applicationStatus) && (view === 'Saved' ? r.applicationStatus === 'Saved' : view === 'Submitted' ? !!r.appliedOn : view === 'This Week' ? r.appliedOn >= a && r.appliedOn <= b : [
            'AIE',
            'MLE'
        ].includes(view) ? r.jobTrack === view : true) && (!q || Object.keys(cols).some((k)=>r[k].toLowerCase().includes(q.toLowerCase())))).sort((x, y)=>dir * x[sort].localeCompare(y[sort], undefined, {
            numeric: true,
            sensitivity: 'base'
        }));
}
function valid(url) {
    try {
        return [
            'https:',
            'http:'
        ].includes(new URL(url).protocol);
    } catch  {
        return false;
    }
}
function el(p, tag, cls = '', text = '') {
    const n = p.ownerDocument.createElement(tag);
    n.className = cls;
    n.textContent = text;
    p.append(n);
    return n;
}
function button(p, icon, label, fn, active = false) {
    const n = el(p, 'button', 'jt-btn' + (active ? ' jt-on' : ''));
    n.title = label;
    if (icon) setIcon(el(n, 'span'), icon);
    if (label) n.append(label);
    n.onclick = fn;
    return n;
}
function pick(p, items, value, cb) {
    const s = el(p, 'select', 'jt-select');
    for (const i of items){
        const o = el(s, 'option', '', i);
        o.value = i;
    }
    s.value = value;
    s.onchange = ()=>cb(s.value);
    return s;
}
function menu(e, items, cb, active = null) {
    const m = new Menu();
    items.forEach(([key, label])=>m.addItem((i)=>i.setTitle(label).setChecked(active instanceof Set ? active.has(key) : active === key).onClick(()=>cb(key))));
    m.showAtMouseEvent(e);
}
class Tracker extends FileView {
    raw = '';
    rows = [];
    history = [];
    busy = false;
    mode = 'All Jobs';
    q = '';
    filter = '';
    group = 'jobTrack';
    sort = 'company';
    dir = 1;
    hidden = new Set([
        'jobTrack'
    ]);
    widths = {};
    selected = new Set();
    fold = new Set();
    limit = 120;
    search = false;
    getViewType() {
        return type;
    }
    getDisplayText() {
        return this.file?.basename || 'Application Tracker';
    }
    getIcon() {
        return 'table-2';
    }
    async onOpen() {
        this.contentEl.classList.add('jt-root');
        this.registerEvent(this.app.vault.on('modify', (f)=>{
            if (f === this.file && !this.busy) this.reload();
        }));
    }
    async onLoadFile(f) {
        this.history = [];
        this.selected.clear();
        this.raw = '';
        await this.reload(f);
    }
    async reload(f = this.file) {
        if (!f) return;
        try {
            const original = this.raw, raw = await this.app.vault.read(f);
            if (this.file !== f || this.busy || original !== this.raw || this.raw === raw && raw) return;
            this.rows = parse(raw).rows;
            this.raw = raw;
            this.history = [];
            this.selected.clear();
            this.draw();
        } catch (err) {
            this.contentEl.textContent = 'Could not read file. ' + err.message;
            this.raw = '';
        }
    }
    async save(change, undo = false) {
        if (this.busy || !this.raw) {
            new Notice('Please retry after saving');
            return false;
        }
        const f = this.file, prev = this.raw;
        this.busy = true;
        try {
            const data = parse(prev);
            if (!undo) change(data.rows);
            const next = undo ? this.history.at(-1) : JSON.stringify(data, null, 2);
            const rows = parse(next).rows;
            await this.app.vault.process(f, (current)=>{
                if (current !== prev) throw Error('File changed elsewhere. Check the latest rows and retry.');
                return next;
            });
            if (this.file !== f) return true;
            if (undo) this.history.pop();
            else {
                this.history.push(prev);
                if (this.history.length > 15) this.history.shift();
            }
            const active = this.contentEl?.ownerDocument.activeElement?.closest('.jt-editable[data-job]');
            this.raw = next;
            this.rows = rows;
            this.selected.clear();
            this.draw(true);
            if (active && this.contentEl) Array.from(this.contentEl.querySelectorAll('.jt-editable')).find((c)=>c.dataset.job === active.dataset.job && c.dataset.field === active.dataset.field)?.click();
            return true;
        } catch (err) {
            new Notice('Edit not saved. ' + err.message, 9000);
            this.draw(true);
            return false;
        } finally{
            this.busy = false;
            if (this.file) await this.reload();
        }
    }
    patch(ids, values) {
        return this.save((rows)=>rows.forEach((r)=>{
                if (ids.has(r.id)) Object.assign(r, values);
            }));
    }
    edit(r) {
        const m = new Modal(this.app), p = m.contentEl, inputs = {};
        m.setTitle(r ? 'Edit job' : 'New job');
        for (const k of [
            'jobTrack',
            'company',
            'role',
            'jobUrl',
            'location',
            'appliedOn',
            'applicationStatus',
            'followUp'
        ]){
            const line = el(p, 'label', 'jt-field', cols[k]?.[0] || 'Job URL');
            const choices = k === 'jobTrack' ? [
                'AIE',
                'MLE'
            ] : k === 'applicationStatus' ? states : null;
            const n = inputs[k] = choices ? pick(line, choices, r?.[k] ?? (k === 'jobTrack' && this.mode === 'MLE' ? 'MLE' : choices[0]), ()=>{}) : el(line, 'input');
            if (!choices) {
                n.type = k === 'appliedOn' ? 'date' : 'text';
                n.value = r?.[k] || '';
            }
        }
        if (r) el(p, 'small', '', r.sources.join(' · '));
        const b = el(p, 'button', 'mod-cta', 'Save');
        b.onclick = async ()=>{
            const v = Object.fromEntries(Object.entries(inputs).map(([k, n])=>[
                    k,
                    n.value.trim()
                ]));
            if (!v.company || !v.role || v.jobUrl && !valid(v.jobUrl)) return new Notice('Check company, position and URL');
            if (v.jobUrl && this.rows.some((x)=>x.id !== r?.id && x.jobUrl === v.jobUrl)) return new Notice('URL already exists');
            if (await (r ? this.patch(new Set([
                r.id
            ]), v) : this.save((rows)=>rows.push({
                    ...v,
                    id: crypto.randomUUID(),
                    sources: [],
                    jd: ''
                })))) m.close();
        };
        m.open();
    }
    async jd(r) {
        try {
            const path = r.jd || 'Job Descriptions/' + (r.company + ' - ' + r.role).replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').slice(0, 65).trim() + ' ' + r.id.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 8) + '.md';
            let file = this.app.vault.getAbstractFileByPath(path);
            if (!r.jd) {
                const folder = path.slice(0, path.lastIndexOf('/'));
                if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
                if (file) return new Notice('JD filename already exists');
                file = await this.app.vault.create(path, valid(r.jobUrl) ? r.jobUrl + '\n' : '');
                if (!await this.patch(new Set([
                    r.id
                ]), {
                    jd: path
                })) new Notice('JD saved separately at ' + path);
            }
            if (file) await this.app.workspace.getLeaf('tab').openFile(file);
            else new Notice('JD moved or missing');
        } catch (e) {
            new Notice(e.message);
        }
    }
    context(e, r) {
        e.preventDefault();
        menu(e, [
            [
                'edit',
                'Edit job'
            ],
            [
                'jd',
                r.jd ? 'Open JD' : 'Create JD'
            ],
            [
                'copy',
                'Copy position'
            ],
            [
                'remove',
                'Remove from tracker'
            ]
        ], (k)=>{
            if (k === 'edit') this.edit(r);
            if (k === 'jd') this.jd(r);
            if (k === 'copy') navigator.clipboard.writeText(r.company + ' · ' + r.role + ' ' + r.jobUrl);
            if (k === 'remove') this.save((rows)=>rows.splice(rows.findIndex((x)=>x.id === r.id), 1));
        });
    }
    draw(keep = false) {
        const p = this.contentEl, old = p.querySelector('.jt-scroll'), top = old?.scrollTop || 0, left = old?.scrollLeft || 0;
        p.replaceChildren();
        const all = query(this.rows, this.mode, this.q, this.filter, this.sort, this.dir), board = this.mode === 'Status Board';
        const bar = el(p, 'div', 'jt-bar');
        const v = button(bar, board ? 'columns-3' : 'table-2', this.mode, (e)=>menu(e, views.map((x)=>[
                    x,
                    x
                ]), (x)=>{
                this.mode = x;
                this.filter = '';
                this.q = '';
                this.selected.clear();
                this.fold.clear();
                this.limit = 120;
                this.draw();
            }, this.mode));
        setIcon(el(v, 'span'), 'chevrons-up-down');
        el(bar, 'span', 'jt-count', all.length + ' results');
        el(bar, 'div', 'jt-space');
        if (this.history.length) button(bar, 'undo-2', '', ()=>this.save(null, true)).title = 'Undo last change';
        const fields = Object.keys(cols).map((k)=>[
                k,
                cols[k][0]
            ]);
        button(bar, 'arrow-up-down', 'Sort', (e)=>menu(e, fields.map(([k, l])=>[
                    k,
                    l + (this.sort === k ? this.dir === 1 ? ' ↑' : ' ↓' : '')
                ]), (k)=>this.order(k), this.sort), true);
        if (!board) button(bar, 'layers', 'Group', (e)=>menu(e, [
                [
                    '',
                    'None'
                ],
                [
                    'jobTrack',
                    'Track'
                ],
                [
                    'applicationStatus',
                    'Application Status'
                ],
                [
                    'location',
                    'Location'
                ],
                [
                    'company',
                    'Company'
                ]
            ], (x)=>{
                this.group = x;
                this.fold.clear();
                this.draw();
            }, this.group), !!this.group);
        button(bar, 'list-filter', 'Filter', (e)=>menu(e, [
                '',
                ...states
            ].map((x)=>[
                    x,
                    x || 'All statuses'
                ]), (x)=>{
                this.filter = x;
                this.selected.clear();
                this.draw();
            }, this.filter), !!this.filter);
        if (!board) button(bar, 'sliders-horizontal', 'Properties', (e)=>menu(e, fields, (k)=>{
                if (this.hidden.has(k)) this.hidden.delete(k);
                else if (this.hidden.size < fields.length - 1) this.hidden.add(k);
                this.draw(true);
            }, new Set(fields.map(([k])=>k).filter((k)=>!this.hidden.has(k)))));
        button(bar, 'search', 'Search', ()=>{
            this.search = !this.search;
            this.q = '';
            this.draw();
            p.querySelector('.jt-search')?.focus();
        }, this.search);
        button(bar, 'plus', 'New', ()=>this.edit(null));
        if (this.search) {
            const n = el(p, 'input', 'jt-search');
            n.type = 'search';
            n.placeholder = 'Search jobs…';
            n.value = this.q;
            n.oninput = ()=>{
                this.q = n.value;
                this.selected.clear();
                const pos = n.selectionStart;
                this.draw();
                const a = p.querySelector('.jt-search');
                a.focus();
                a.setSelectionRange(pos, pos);
            };
            n.onkeydown = (e)=>{
                if (e.key === 'Escape') {
                    this.search = false;
                    this.q = '';
                    this.draw();
                }
            };
        }
        if (this.selected.size) {
            const b = el(p, 'div', 'jt-bar');
            el(b, 'span', '', this.selected.size + ' selected');
            button(b, 'list', 'Set status', (e)=>menu(e, states.map((s)=>[
                        s,
                        s
                    ]), (x)=>this.patch(this.selected, {
                        applicationStatus: x
                    })));
            button(b, 'x', 'Clear', ()=>{
                this.selected.clear();
                this.draw(true);
            });
        }
        const box = el(p, 'div', 'jt-scroll');
        if (board) this.board(box, all);
        else this.table(box, all);
        if (!all.length && !board) el(box, 'div', 'jt-empty', 'No matching jobs');
        if (keep) {
            box.scrollTop = top;
            box.scrollLeft = left;
        }
    }
    order(k) {
        this.dir = this.sort === k ? -this.dir : 1;
        this.sort = k;
        this.draw();
    }
    position(p, r) {
        if (valid(r.jobUrl)) {
            const a = el(p, 'a', 'external-link', r.role);
            a.href = r.jobUrl;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
        } else el(p, 'span', '', r.role);
    }
    editable(c, r, k) {
        const role = k === 'role', link = role && valid(r.jobUrl);
        let timer, editing = false;
        c.classList.add(role ? 'jt-position' : 'jt-editable');
        c.dataset.field = k;
        c.dataset.job = r.id;
        const render = ()=>{
            c.replaceChildren();
            c.title = r[k] + (role ? ' · Double-click to edit' : ' · Click to edit');
            if (role) this.position(c, r);
            else el(c, 'span', '', r[k]);
            if (k === 'company' && r.jd) {
                const jd = button(c, 'file-text', '', (e)=>{
                    e.stopPropagation();
                    this.jd(r);
                });
                jd.title = 'Open JD';
                jd.ariaLabel = 'Open JD';
            }
        };
        const begin = ()=>{
            clearTimeout(timer);
            if (editing) return;
            editing = true;
            c.replaceChildren();
            const n = el(c, 'input', 'jt-input');
            n.type = 'text';
            n.value = r[k];
            n.ariaLabel = 'Edit ' + cols[k][0];
            n.onkeydown = (e)=>{
                if (e.key === 'Escape' || e.key === 'Enter') {
                    if (e.isComposing) return;
                    e.stopPropagation();
                    e.preventDefault();
                    if (e.key === 'Escape') n.value = r[k];
                    n.blur();
                }
            };
            n.onblur = ()=>{
                const value = n.value.trim();
                editing = false;
                render();
                if (!value && k !== 'location') {
                    new Notice('Company and Position are required');
                    return;
                }
                if (value !== r[k]) this.patch(new Set([
                    r.id
                ]), {
                    [k]: value
                });
            };
            n.focus();
            n.select();
        };
        c.onclick = (e)=>{
            if (editing || e.target.closest('button')) return;
            if (!role) {
                begin();
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            clearTimeout(timer);
            if (e.detail >= 2) {
                begin();
                return;
            }
            if (link) timer = setTimeout(()=>{
                if (!editing && c.isConnected) c.ownerDocument.defaultView.open(r.jobUrl, '_blank', 'noopener,noreferrer');
            }, 430);
        };
        c.ondblclick = (e)=>{
            if (!role || editing) return;
            e.preventDefault();
            e.stopPropagation();
            begin();
        };
        render();
    }
    table(box, all) {
        const keys = Object.keys(cols).filter((k)=>!this.hidden.has(k));
        const grid = el(box, 'div', 'jt-grid');
        const size = ()=>{
            grid.style.gridTemplateColumns = '32px ' + keys.map((k, i)=>{
                const w = (this.widths[k] || cols[k][1]) + 'px';
                return i === keys.length - 1 ? 'minmax(' + w + ',1fr)' : w;
            }).join(' ');
        };
        size();
        const checkbox = (p, checked, cb)=>{
            const n = el(p, 'input');
            n.type = 'checkbox';
            n.checked = checked;
            n.onchange = ()=>{
                cb(n.checked);
                this.draw(true);
            };
            return n;
        };
        checkbox(el(grid, 'div', 'jt-head jt-check'), !!all.length && all.every((r)=>this.selected.has(r.id)), (v)=>this.selected = v ? new Set(all.map((r)=>r.id)) : new Set()).title = 'Select all matching jobs';
        for (const k of keys){
            const h = el(grid, 'div', 'jt-head');
            const b = button(h, cols[k][2], cols[k][0], ()=>this.order(k));
            if (this.sort === k) setIcon(el(b, 'span'), this.dir === 1 ? 'arrow-up' : 'arrow-down');
            const handle = el(h, 'div', 'jt-resize');
            handle.onpointerdown = (e)=>{
                const start = e.clientX, w = h.offsetWidth;
                handle.setPointerCapture(e.pointerId);
                handle.onpointermove = (ev)=>{
                    this.widths[k] = Math.max(85, w + ev.clientX - start);
                    size();
                };
                handle.onlostpointercapture = ()=>handle.onpointermove = null;
            };
        }
        const groups = new Map();
        for (const r of all){
            const key = r[this.group] || '—';
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(r);
        }
        for (const [key, rows] of [
            ...groups
        ].sort(([a], [b])=>this.group === 'applicationStatus' ? states.indexOf(a) - states.indexOf(b) : a.localeCompare(b))){
            if (this.group) {
                const h = el(grid, 'div', 'jt-group');
                setIcon(el(h, 'span'), this.fold.has(key) ? 'chevron-right' : 'chevron-down');
                el(h, 'span', '', cols[this.group][0]);
                el(h, 'strong', '', key);
                el(h, 'small', '', String(rows.length));
                h.onclick = ()=>{
                    if (this.fold.has(key)) this.fold.delete(key);
                    else this.fold.add(key);
                    this.draw(true);
                };
                if (this.fold.has(key)) continue;
            }
            for (const r of rows.slice(0, this.limit)){
                const row = el(grid, 'div', 'jt-row' + (this.selected.has(r.id) ? ' jt-picked' : ''));
                row.oncontextmenu = (e)=>this.context(e, r);
                checkbox(el(row, 'div', 'jt-cell jt-check'), this.selected.has(r.id), (v)=>v ? this.selected.add(r.id) : this.selected.delete(r.id)).ariaLabel = 'Select ' + r.company;
                for (const k of keys){
                    const c = el(row, 'div', 'jt-cell');
                    c.title = r[k];
                    const patch = (value)=>{
                        if (value !== r[k]) this.patch(new Set([
                            r.id
                        ]), {
                            [k]: value
                        });
                    };
                    if (k === 'role' || k === 'company' || k === 'location') this.editable(c, r, k);
                    else if (k === 'applicationStatus') pick(c, states, r[k], patch).ariaLabel = 'Status · ' + r.company;
                    else if (k === 'appliedOn' || k === 'followUp') {
                        const n = el(c, 'input', 'jt-input');
                        n.type = k === 'appliedOn' ? 'date' : 'text';
                        n.value = r[k];
                        n.ariaLabel = cols[k][0] + ' · ' + r.company;
                        n.onkeydown = (e)=>{
                            if (e.key === 'Escape') {
                                n.value = r[k];
                                n.blur();
                            }
                            if (e.key === 'Enter') n.blur();
                        };
                        n.onchange = ()=>patch(n.value);
                        if (k === 'appliedOn') {
                            n.classList.toggle('jt-blank', !r[k]);
                            n.onclick = ()=>{
                                try {
                                    n.showPicker();
                                } catch  {}
                            };
                        }
                    } else el(c, 'span', '', r[k]);
                }
            }
            if (rows.length > this.limit) button(el(grid, 'div', 'jt-group'), 'plus', 'Show more · ' + (rows.length - this.limit), ()=>{
                this.limit += 120;
                this.draw(true);
            });
        }
    }
    board(box, all) {
        const wrap = el(box, 'div', 'jt-board');
        for (const status of states){
            const lane = el(wrap, 'div', 'jt-lane'), rows = all.filter((r)=>r.applicationStatus === status);
            el(lane, 'div', 'jt-lanehead', status + '   ' + rows.length);
            lane.ondragover = (e)=>{
                e.preventDefault();
                lane.classList.add('jt-over');
            };
            lane.ondragleave = ()=>lane.classList.remove('jt-over');
            lane.ondrop = (e)=>{
                e.preventDefault();
                lane.classList.remove('jt-over');
                const id = e.dataTransfer.getData('application/x-application-tracker-job');
                if (all.some((r)=>r.id === id && r.applicationStatus !== status)) this.patch(new Set([
                    id
                ]), {
                    applicationStatus: status
                });
            };
            for (const r of rows){
                const card = el(lane, 'div', 'jt-card');
                card.draggable = true;
                card.ondragstart = (e)=>e.dataTransfer.setData('application/x-application-tracker-job', r.id);
                card.oncontextmenu = (e)=>this.context(e, r);
                card.ondblclick = ()=>this.edit(r);
                el(card, 'strong', '', r.company);
                this.position(card, r);
                el(card, 'small', '', [
                    r.jobTrack,
                    r.location,
                    r.appliedOn
                ].filter(Boolean).join(' · '));
                if (r.followUp) el(card, 'div', '', r.followUp);
            }
        }
    }
}
module.exports = class ApplicationTracker extends Plugin {
    async onload() {
        this.registerView(type, (leaf)=>new Tracker(leaf));
        this.registerExtensions([
            'jobs'
        ], type);
        this.registerMarkdownCodeBlockProcessor('application-summary', (source, root, ctx)=>{
            const child = new (require('obsidian')).MarkdownRenderChild(root);
            ctx.addChild(child);
            const render = async ()=>{
                const f = this.app.vault.getAbstractFileByPath(trackerPath);
                if (!f) return;
                const range = source.trim().split(/\s+/);
                const [from, to] = range.length === 2 ? range : week();
                const jobs = parse(await this.app.vault.read(f)).rows.filter((r)=>r.appliedOn >= from && r.appliedOn <= to);
                root.replaceChildren();
                el(root, 'strong', '', jobs.length + ' submitted');
                if (jobs.length) {
                    const list = el(root, 'ul');
                    for (const job of jobs)el(list, 'li', '', [
                        job.appliedOn,
                        job.company,
                        job.role,
                        job.applicationStatus
                    ].join(' · '));
                }
            };
            child.registerEvent(this.app.vault.on('modify', (f)=>{
                if (f.path === trackerPath) render();
            }));
            return render();
        });
        this.addCommand({
            id: 'open-tracker',
            name: 'Open application tracker',
            callback: async ()=>{
                const vault = this.app.vault;
                const f = vault.getAbstractFileByPath(trackerPath) || await vault.create(trackerPath, JSON.stringify({
                    version: 1,
                    rows: []
                }, null, 2));
                if (f) await this.app.workspace.getLeaf('tab').openFile(f);
                else new Notice('Tracker file missing');
            }
        });
    }
};
module.exports.helpers = {
    Tracker,
    query,
    parse,
    week,
    valid,
    states,
    views
};
