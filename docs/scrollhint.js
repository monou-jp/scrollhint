/*! scrollhint.js - lightweight scroll section switcher (BSD-3-Clause) */
/*!
 * ScrollHint.js v0.2.0
 * Copyright (c) 2026 門王 (https://monou.jp)
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 * 3. Neither the name of the copyright holder nor the names of its
 *    contributors may be used to endorse or promote products derived from
 *    this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE
 * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
 * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 * POSSIBILITY OF SUCH DAMAGE.
 */

(function (factory) {
    'use strict';
    var hasWindow = typeof window !== 'undefined';
    var api = factory(hasWindow ? window : null, typeof document !== 'undefined' ? document : null);

    // CommonJS (bundlers / SSR import). Importing on the server is safe; scrollhint() returns null there.
    if (typeof module === 'object' && module && module.exports) module.exports = api;

    // Classic <script> usage
    if (hasWindow) window.scrollhint = api;
})(function (window, document) {
    'use strict';

    var VERSION = '0.2.0';

    // ------------------------------
    // Defaults (can be overwritten by window.SCROLLHINT_CONFIG)
    // ------------------------------
    var DEFAULT_CONFIG = {
        // sections: Array | String (selector) | NodeList | Element
        sections: [],

        // Scroll container. null = window. Element or selector for an inner scrolling box.
        container: null,

        // fixed header offset
        offset: 0, // number or function(){ return number; }

        // active class applied to section itself (default)
        activeClass: 'is-active',

        // optional class applied to <html> for "enabled" styling
        rootClass: '',

        // Enter/active line position inside viewport:
        // 'top'|'center'|'bottom' or number(0..1) => 0=top, 0.5=center, 1=bottom
        enterAt: 'top',

        // When true, bind TOC links automatically:
        // - if section has data-scrollhint-toc => bind to that selector (works even when bindTOC=false)
        // - if section has id => bind to links inside `tocSelector` pointing to "#id"
        bindTOC: false,
        tocSelector: '', // e.g. '.toc' or '.toc, .site-nav' (used only when bindTOC=true)
        tocClass: 'is-current',

        // aria-current value set on auto-bound TOC links while active. false to disable.
        ariaCurrent: 'location',

        // When the page is scrolled to the very bottom, activate the last visible section
        // (otherwise a short last section can never reach the enter line).
        activateLastAtBottom: true,

        // Global callbacks (called in addition to per-section callbacks)
        onEnter: null,   // function(ctx)
        onLeave: null,   // function(ctx)
        onChange: null,  // function(nextCtx|null, prevCtx|null)
        onUpdate: null,  // function(ctx) while active section stays same

        // Performance
        useRAF: true,
        throttle: 50,

        // Direction
        detectDirection: true,

        // Re-measure after DOMContentLoaded / load / short delay
        // (helps for late-loading fonts/images in LPs)
        softRefresh: true,
        softRefreshDelay: 400,

        // Re-measure automatically when the page/sections change size (ResizeObserver, if available)
        observeResize: true,

        // Debug
        debug: false
    };

    // ------------------------------
    // Utilities (ES5)
    // ------------------------------
    var hasOwn = Object.prototype.hasOwnProperty;

    function extend(target, src) {
        var k;
        if (!src || typeof src !== 'object') return target;
        for (k in src) {
            if (!hasOwn.call(src, k)) continue;
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
            target[k] = src[k];
        }
        return target;
    }
    function isFn(v) { return typeof v === 'function'; }
    function isStr(v) { return typeof v === 'string'; }
    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function isEl(v) { return !!v && v.nodeType === 1; }
    function isArrayLike(v) {
        return !!v && typeof v === 'object' && !isEl(v) && typeof v.length === 'number';
    }

    function toNumber(v) {
        var n = isNum(v) ? v : parseFloat(v);
        return isFinite(n) ? n : 0;
    }

    function toArray(list) {
        var arr = [];
        var i;
        if (!list) return arr;
        for (i = 0; i < list.length; i++) arr.push(list[i]);
        return arr;
    }

    function log(cfg, level, args) {
        if (!cfg.debug || !window.console) return;
        var fn = window.console[level] || window.console.log;
        if (fn) fn.apply(window.console, ['[scrollhint]'].concat(args));
    }

    function selectAll(selector, cfg) {
        if (!isStr(selector) || !selector) return [];
        try { return toArray(document.querySelectorAll(selector)); }
        catch (e) {
            if (cfg) log(cfg, 'warn', ['invalid selector:', selector]);
            return [];
        }
    }

    function resolveElement(target) {
        var el;
        if (isEl(target)) return target;
        if (isStr(target) && target) {
            // "#id" first via getElementById: works for ids that are not valid CSS (e.g. "#1st", "#a.b")
            if (target.charAt(0) === '#' && target.length > 1) {
                el = document.getElementById(target.slice(1));
                if (el) return el;
            }
            try { return document.querySelector(target); } catch (e) { return null; }
        }
        return null;
    }

    function splitTokens(str) {
        var out = [];
        var parts, i;
        if (!isStr(str)) return out;
        parts = str.split(/\s+/);
        for (i = 0; i < parts.length; i++) if (parts[i]) out.push(parts[i]);
        return out;
    }

    function addClass(el, cls) {
        var list = splitTokens(cls);
        var i;
        if (!el) return;
        for (i = 0; i < list.length; i++) {
            if (el.classList) el.classList.add(list[i]);
            else if ((' ' + el.className + ' ').indexOf(' ' + list[i] + ' ') === -1) {
                el.className = (el.className ? el.className + ' ' : '') + list[i];
            }
        }
    }

    function removeClass(el, cls) {
        var list = splitTokens(cls);
        var i, s;
        if (!el) return;
        for (i = 0; i < list.length; i++) {
            if (el.classList) { el.classList.remove(list[i]); continue; }
            s = ' ' + el.className + ' ';
            while (s.indexOf(' ' + list[i] + ' ') !== -1) s = s.replace(' ' + list[i] + ' ', ' ');
            el.className = s.replace(/^\s+|\s+$/g, '');
        }
    }

    function now() { return Date.now ? Date.now() : +new Date(); }

    function getOffset(cfg) {
        var v;
        try { v = isFn(cfg.offset) ? cfg.offset() : cfg.offset; }
        catch (e) {
            log(cfg, 'warn', ['offset() threw:', e]);
            return 0;
        }
        return toNumber(v);
    }

    function getEnterRatio(cfg) {
        var v = cfg.enterAt;
        if (v === 'center') return 0.5;
        if (v === 'bottom') return 1;
        if (v === 'top' || v == null) return 0;
        if (isStr(v) && /%\s*$/.test(v)) v = parseFloat(v) / 100;
        v = toNumber(v);
        if (v < 0) return 0;
        if (v > 1) return 1;
        return v;
    }

    // Split a selector list on top-level commas (ignores commas in (), [] and quotes).
    function splitSelectorList(sel) {
        var out = [];
        var depth = 0;
        var quote = '';
        var start = 0;
        var i, c, part;
        if (!isStr(sel)) return out;
        for (i = 0; i < sel.length; i++) {
            c = sel.charAt(i);
            if (c === '\\') { i++; continue; }
            if (quote) { if (c === quote) quote = ''; continue; }
            if (c === '"' || c === "'") quote = c;
            else if (c === '(' || c === '[') depth++;
            else if ((c === ')' || c === ']') && depth > 0) depth--;
            else if (c === ',' && depth === 0) {
                part = sel.slice(start, i).replace(/^\s+|\s+$/g, '');
                if (part) out.push(part);
                start = i + 1;
            }
        }
        part = sel.slice(start).replace(/^\s+|\s+$/g, '');
        if (part) out.push(part);
        return out;
    }

    function stripTrailingSlash(p) {
        return (p && p.length > 1) ? p.replace(/\/+$/, '') : p;
    }

    // Does this <a> point to "#id" on the current page?
    // Accepts "#id", "#%E6%A6%82%E8%A6%81" (encoded) and "/this/page#id" / "https://host/this/page#id".
    function isSamePageHashLink(a, id) {
        var href = a.getAttribute ? a.getAttribute('href') : null;
        var idx, hash, loc;
        if (!href) return false;
        idx = href.indexOf('#');
        if (idx < 0) return false;
        hash = href.slice(idx + 1);
        if (hash !== id) {
            try { hash = decodeURIComponent(hash); } catch (e) { return false; }
            if (hash !== id) return false;
        }
        if (idx === 0) return true;

        loc = window.location;
        if (!loc || a.host == null || a.pathname == null) return false;
        return a.protocol === loc.protocol &&
            a.host === loc.host &&
            stripTrailingSlash(a.pathname) === stripTrailingSlash(loc.pathname);
    }

    function safeCall(cfg, fn, thisArg, args) {
        if (!isFn(fn)) return;
        try { fn.apply(thisArg, args); }
        catch (e) {
            // Keep internal state consistent, but don't swallow the error:
            // rethrow asynchronously so it reaches window.onerror / error trackers.
            log(cfg, 'error', ['callback threw:', e]);
            window.setTimeout(function () { throw e; }, 0);
        }
    }

    // ------------------------------
    // Normalization
    // ------------------------------
    function normalizeApplyTo(applyTo) {
        // ensure array of {selector|element|elements, className, ariaCurrent}
        var out = [];
        var i, it;
        if (!applyTo) return out;
        if (!isArrayLike(applyTo)) applyTo = [applyTo];
        for (i = 0; i < applyTo.length; i++) {
            it = applyTo[i];
            if (!it) continue;
            out.push({
                selector: it.selector,
                element: it.element,
                className: it.className,
                ariaCurrent: it.ariaCurrent,
                resolve: null
            });
        }
        return out;
    }

    function getSectionIdSelector(el) {
        return (el && el.id) ? '#' + el.id : '';
    }

    function buildAutoTOCApplyTo(cfg, sectionEl) {
        // Priority:
        // 1) data-scrollhint-toc on section => selector
        // 2) bindTOC + tocSelector + section id => links in tocSelector pointing to #id
        var custom = sectionEl.getAttribute ? sectionEl.getAttribute('data-scrollhint-toc') : '';
        var id, scopes, linkSelector, i;

        if (custom) {
            return { selector: custom, className: cfg.tocClass, ariaCurrent: cfg.ariaCurrent, resolve: null };
        }

        if (!cfg.bindTOC || !cfg.tocSelector || !sectionEl.id) return null;

        id = sectionEl.id;
        scopes = splitSelectorList(cfg.tocSelector);
        linkSelector = [];
        for (i = 0; i < scopes.length; i++) {
            linkSelector.push(scopes[i] + ' a[href*="#"]');
            linkSelector.push(scopes[i] + '[href*="#"]'); // tocSelector may point at links directly
        }
        linkSelector = linkSelector.join(', ');

        return {
            selector: '',
            className: cfg.tocClass,
            ariaCurrent: cfg.ariaCurrent,
            // Resolved on every toggle so TOCs rendered later still work.
            resolve: function () {
                var links = selectAll(linkSelector, cfg);
                var out = [];
                var j;
                for (j = 0; j < links.length; j++) {
                    if (isSamePageHashLink(links[j], id)) out.push(links[j]);
                }
                return out;
            }
        };
    }

    function normalizeSectionItem(cfg, item) {
        // item can be:
        // - {target, ...}
        // - Element (target itself)
        // - String selector
        var targetEl, applyTo, auto;

        if (!item) return null;
        if (isEl(item) || isStr(item)) item = { target: item };

        targetEl = resolveElement(item.target);
        if (!targetEl) {
            log(cfg, 'warn', ['section target not found:', item.target]);
            return null;
        }

        applyTo = normalizeApplyTo(item.applyTo);
        auto = buildAutoTOCApplyTo(cfg, targetEl);
        if (auto) applyTo.push(auto);

        return {
            id: item.id || getSectionIdSelector(targetEl),
            target: targetEl,
            enterClass: item.enterClass || cfg.activeClass,
            applyTo: applyTo,
            onEnter: item.onEnter || null,
            onLeave: item.onLeave || null,
            onUpdate: item.onUpdate || null, // per-section update hook (optional)
            _active: false,
            _top: 0,
            _bottom: 0
        };
    }

    function normalizeSections(cfg) {
        // cfg.sections can be:
        // - Array of configs/elements/selectors
        // - selector string: ".js-section"
        // - NodeList / HTMLCollection
        // - single Element
        var raw = cfg.sections;
        var items;
        var out = [];
        var i, norm;

        if (isStr(raw)) items = selectAll(raw, cfg);
        else if (isEl(raw)) items = [raw];
        else if (isArrayLike(raw)) items = toArray(raw);
        else items = [];

        for (i = 0; i < items.length; i++) {
            norm = normalizeSectionItem(cfg, items[i]);
            if (norm) out.push(norm);
        }

        if (!out.length) log(cfg, 'warn', ['no sections found for', raw]);
        return out;
    }

    // ------------------------------
    // Core
    // ------------------------------
    function ScrollHint(userOptions) {
        var cfg = extend({}, DEFAULT_CONFIG);
        extend(cfg, userOptions);
        if (window.SCROLLHINT_CONFIG) extend(cfg, window.SCROLLHINT_CONFIG);

        this.cfg = cfg;
        this.version = VERSION;
        this.sections = [];
        this._activeIndex = -1;

        this._container = null;
        this._ticking = false;
        this._rafId = 0;
        this._throttleTimer = 0;
        this._softTimer = 0;
        this._needsRefresh = false;
        this._paused = false;
        this._destroyed = false;
        this._ro = null;

        this._dir = 'down';
        this._lastRun = 0;

        this._onScroll = this._onScroll.bind(this);
        this._onResize = this._onResize.bind(this);
        this._onLoad = this._onLoad.bind(this);

        this._init();
    }

    ScrollHint.prototype._init = function () {
        var cfg = this.cfg;
        var self = this;

        if (cfg.container) {
            this._container = resolveElement(cfg.container);
            if (!this._container) log(cfg, 'warn', ['container not found, falling back to window:', cfg.container]);
        }

        this._lastY = this._getScrollY();
        this.sections = normalizeSections(cfg);

        if (cfg.rootClass) addClass(document.documentElement, cfg.rootClass);

        this.refresh();
        this._bind();
        this._observe();
        this._schedule(); // initial run (async, so the instance is returned before callbacks fire)

        // soft refresh for late layout changes (fonts/images)
        if (cfg.softRefresh) {
            this._softTimer = window.setTimeout(function () {
                self._softTimer = 0;
                self._requestRefresh();
            }, toNumber(cfg.softRefreshDelay));
        }
    };

    ScrollHint.prototype._scrollTarget = function () {
        return this._container || window;
    };

    ScrollHint.prototype._bind = function () {
        var cfg = this.cfg;
        this._scrollTarget().addEventListener('scroll', this._onScroll, { passive: true });
        window.addEventListener('resize', this._onResize);
        window.addEventListener('orientationchange', this._onResize);
        if (cfg.softRefresh) {
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', this._onLoad);
            if (document.readyState !== 'complete') window.addEventListener('load', this._onLoad);
        }
    };

    ScrollHint.prototype._unbind = function () {
        this._scrollTarget().removeEventListener('scroll', this._onScroll, { passive: true });
        window.removeEventListener('resize', this._onResize);
        window.removeEventListener('orientationchange', this._onResize);
        document.removeEventListener('DOMContentLoaded', this._onLoad);
        window.removeEventListener('load', this._onLoad);
    };

    ScrollHint.prototype._observe = function () {
        var self = this;
        var i;
        if (!this.cfg.observeResize || !window.ResizeObserver) return;

        if (!this._ro) {
            this._ro = new window.ResizeObserver(function () { self._requestRefresh(); });
        } else {
            this._ro.disconnect();
        }
        if (document.body) this._ro.observe(document.body);
        if (this._container) this._ro.observe(this._container);
        for (i = 0; i < this.sections.length; i++) this._ro.observe(this.sections[i].target);
    };

    ScrollHint.prototype._getScrollY = function () {
        var c = this._container;
        if (c) return c.scrollTop || 0;
        return window.pageYOffset || document.documentElement.scrollTop || (document.body && document.body.scrollTop) || 0;
    };

    ScrollHint.prototype._getViewportHeight = function () {
        var c = this._container;
        if (c) return c.clientHeight || 0;
        return window.innerHeight || document.documentElement.clientHeight || 0;
    };

    ScrollHint.prototype._getScrollHeight = function () {
        var c = this._container;
        if (c) return c.scrollHeight || 0;
        return Math.max(
            document.documentElement.scrollHeight || 0,
            (document.body && document.body.scrollHeight) || 0
        );
    };

    ScrollHint.prototype._isAtBottom = function () {
        var vh = this._getViewportHeight();
        var sh = this._getScrollHeight();
        if (sh <= vh + 1) return false; // not scrollable
        return this._getScrollY() + vh >= sh - 2;
    };

    ScrollHint.prototype._onScroll = function () {
        var y;
        if (this._paused || this._destroyed) return;

        if (this.cfg.detectDirection) {
            y = this._getScrollY();
            if (y !== this._lastY) this._dir = (y > this._lastY) ? 'down' : 'up';
            this._lastY = y;
        }

        this._schedule();
    };

    ScrollHint.prototype._onResize = function () {
        this._requestRefresh();
    };

    ScrollHint.prototype._onLoad = function () {
        this._requestRefresh();
    };

    ScrollHint.prototype._requestRefresh = function () {
        if (this._destroyed) return;
        this._needsRefresh = true;
        if (!this._paused) this._schedule();
    };

    ScrollHint.prototype._schedule = function () {
        var self = this;
        var cfg = this.cfg;
        var wait, elapsed;

        if (this._destroyed) return;

        if (cfg.useRAF && window.requestAnimationFrame) {
            if (this._ticking) return;
            this._ticking = true;
            this._rafId = window.requestAnimationFrame(function () {
                self._ticking = false;
                self._rafId = 0;
                self._run();
            });
            return;
        }

        // throttle fallback (leading + trailing, so the final position is always applied)
        wait = Math.max(0, toNumber(cfg.throttle));
        elapsed = now() - this._lastRun;
        if (elapsed >= wait) {
            this._lastRun = now();
            this._run();
            return;
        }
        if (!this._throttleTimer) {
            this._throttleTimer = window.setTimeout(function () {
                self._throttleTimer = 0;
                self._lastRun = now();
                self._run();
            }, wait - elapsed);
        }
    };

    ScrollHint.prototype.refresh = function () {
        // cache section positions (document / container coords)
        var i, rect;
        var scrollY = this._getScrollY();
        var originTop = 0;
        var c = this._container;

        this._needsRefresh = false;
        if (c) originTop = c.getBoundingClientRect().top + (c.clientTop || 0);

        for (i = 0; i < this.sections.length; i++) {
            rect = this.sections[i].target.getBoundingClientRect();
            this.sections[i]._top = rect.top - originTop + scrollY;
            this.sections[i]._bottom = rect.bottom - originTop + scrollY;
        }
    };

    ScrollHint.prototype._getLine = function () {
        // "line" in document coordinates: scrollY + offset + (viewport height * ratio)
        return this._getScrollY() + getOffset(this.cfg) + (this._getViewportHeight() * getEnterRatio(this.cfg));
    };

    ScrollHint.prototype._findActiveIndex = function (line) {
        var sections = this.sections;
        var activeIndex = -1;
        var i, s, y, vh;

        for (i = 0; i < sections.length; i++) {
            s = sections[i];
            if (line >= s._top && line < s._bottom) {
                activeIndex = i;
                break;
            }
        }

        if (this.cfg.activateLastAtBottom && this._isAtBottom()) {
            y = this._getScrollY();
            vh = this._getViewportHeight();
            for (i = sections.length - 1; i >= 0; i--) {
                s = sections[i];
                if (s._bottom > s._top && s._top < y + vh && s._bottom > y) {
                    if (i > activeIndex) activeIndex = i;
                    break;
                }
            }
        }

        return activeIndex;
    };

    ScrollHint.prototype._run = function () {
        var cfg = this.cfg;
        var line, activeIndex, prev, next;

        if (this._destroyed || this._paused) return;
        if (this._needsRefresh) this.refresh();

        line = this._getLine();
        activeIndex = this._findActiveIndex(line);

        if (activeIndex === this._activeIndex) {
            if (activeIndex >= 0) this._update(this.sections[activeIndex], line);
            return;
        }

        prev = (this._activeIndex >= 0) ? this.sections[this._activeIndex] : null;
        next = (activeIndex >= 0) ? this.sections[activeIndex] : null;

        // update state first so getActive() is correct inside callbacks
        this._activeIndex = activeIndex;

        if (prev) this._deactivate(prev, line);
        if (next) this._activate(next, line);

        if (isFn(cfg.onChange)) {
            safeCall(cfg, cfg.onChange, this, [next ? this._ctx(next, line) : null, prev ? this._ctx(prev, line) : null]);
        }

        log(cfg, 'log', ['active:', next ? next.id : '(none)', 'dir:', this._dir, 'line:', line]);
    };

    ScrollHint.prototype._applyTargets = function (applyTo, active) {
        var i, j, item, els, el, aria;

        for (i = 0; i < applyTo.length; i++) {
            item = applyTo[i];

            if (item.resolve) els = item.resolve();
            else if (isEl(item.element)) els = [item.element];
            else if (isArrayLike(item.element)) els = toArray(item.element);
            else if (item.selector) els = selectAll(item.selector, this.cfg);
            else els = [];

            aria = item.ariaCurrent ? String(item.ariaCurrent) : '';

            for (j = 0; j < els.length; j++) {
                el = els[j];
                if (!isEl(el)) continue;
                if (active) {
                    addClass(el, item.className);
                    if (aria) el.setAttribute('aria-current', aria);
                } else {
                    removeClass(el, item.className);
                    if (aria && el.getAttribute('aria-current') === aria) el.removeAttribute('aria-current');
                }
            }
        }
    };

    ScrollHint.prototype._ctx = function (s, line) {
        var progress = (line - s._top) / Math.max(1, (s._bottom - s._top));
        return {
            section: s.target,
            id: s.id,
            index: this._indexOf(s),
            direction: this._dir,
            scrollY: this._getScrollY(),
            line: line,
            top: s._top,
            bottom: s._bottom,
            progress: Math.max(0, Math.min(1, progress))
        };
    };

    ScrollHint.prototype._indexOf = function (s) {
        var i;
        for (i = 0; i < this.sections.length; i++) if (this.sections[i] === s) return i;
        return -1;
    };

    ScrollHint.prototype._setState = function (s, active) {
        s._active = active;
        if (active) addClass(s.target, s.enterClass);
        else removeClass(s.target, s.enterClass);
        this._applyTargets(s.applyTo, active);
    };

    ScrollHint.prototype._activate = function (s, line) {
        var ctx;
        this._setState(s, true);
        ctx = this._ctx(s, line);
        safeCall(this.cfg, s.onEnter, s, [ctx]);
        safeCall(this.cfg, this.cfg.onEnter, this, [ctx]);
    };

    ScrollHint.prototype._deactivate = function (s, line) {
        var ctx;
        this._setState(s, false);
        ctx = this._ctx(s, line);
        safeCall(this.cfg, s.onLeave, s, [ctx]);
        safeCall(this.cfg, this.cfg.onLeave, this, [ctx]);
    };

    ScrollHint.prototype._update = function (s, line) {
        // per-section onUpdate (optional) + global onUpdate (optional)
        var ctx;
        if (!isFn(s.onUpdate) && !isFn(this.cfg.onUpdate)) return;
        ctx = this._ctx(s, line);
        safeCall(this.cfg, s.onUpdate, s, [ctx]);
        safeCall(this.cfg, this.cfg.onUpdate, this, [ctx]);
    };

    ScrollHint.prototype._resolveSection = function (target) {
        var i, el;
        if (isNum(target)) return this.sections[target] || null;
        if (target && target.target && isEl(target.target)) target = target.target;
        el = resolveElement(target);
        if (!el) return null;
        for (i = 0; i < this.sections.length; i++) if (this.sections[i].target === el) return this.sections[i];
        return null;
    };

    // ------------------------------
    // Public instance methods
    // ------------------------------
    ScrollHint.prototype.destroy = function () {
        var cfg = this.cfg;
        var active = this.getActive();
        var i;

        if (this._destroyed) return;

        this._unbind();
        if (this._ro) { this._ro.disconnect(); this._ro = null; }
        if (this._rafId && window.cancelAnimationFrame) window.cancelAnimationFrame(this._rafId);
        if (this._throttleTimer) window.clearTimeout(this._throttleTimer);
        if (this._softTimer) window.clearTimeout(this._softTimer);
        this._rafId = 0;
        this._ticking = false;
        this._throttleTimer = 0;
        this._softTimer = 0;

        // fire onLeave only for the section that was actually active
        this._activeIndex = -1;
        if (active) this._deactivate(active, this._getLine());

        // cleanup classes (no callbacks)
        for (i = 0; i < this.sections.length; i++) this._setState(this.sections[i], false);

        if (cfg.rootClass) removeClass(document.documentElement, cfg.rootClass);
        this._destroyed = true;
    };

    ScrollHint.prototype.pause = function () { this._paused = true; };

    ScrollHint.prototype.resume = function () {
        if (this._destroyed) return;
        this._paused = false;
        this._lastY = this._getScrollY();
        this.refresh();
        this._schedule();
    };

    ScrollHint.prototype.refreshNow = function () {
        if (this._destroyed) return;
        this.refresh();
        this._schedule();
    };

    // Re-collect sections (e.g. after DOM was replaced). Optionally pass new `sections`.
    ScrollHint.prototype.rebuild = function (sections) {
        var prev = this.getActive();
        var i, found = -1;

        if (this._destroyed) return;
        if (sections !== undefined) this.cfg.sections = sections;

        for (i = 0; i < this.sections.length; i++) this._setState(this.sections[i], false);
        this.sections = normalizeSections(this.cfg);
        this._activeIndex = -1;

        if (prev) {
            for (i = 0; i < this.sections.length; i++) {
                if (this.sections[i].target === prev.target) { found = i; break; }
            }
            if (found >= 0) {
                // same section is still there: keep it active silently
                this._setState(this.sections[found], true);
                this._activeIndex = found;
            } else {
                safeCall(this.cfg, prev.onLeave, prev, [this._ctx(prev, this._getLine())]);
                safeCall(this.cfg, this.cfg.onLeave, this, [this._ctx(prev, this._getLine())]);
            }
        }

        this._observe();
        this.refresh();
        this._schedule();
    };

    // Scroll so that the section top sits right under the offset (fixed header).
    // target: index | '#id' | selector | Element | section object
    // options: { behavior: 'auto' | 'smooth' }
    ScrollHint.prototype.scrollTo = function (target, options) {
        var s = this._resolveSection(target);
        var el = s ? s.target : resolveElement(target);
        var c = this._container;
        var behavior = (options && options.behavior) || 'auto';
        var top, rect, originTop;

        if (!el) return false;

        rect = el.getBoundingClientRect();
        originTop = c ? c.getBoundingClientRect().top + (c.clientTop || 0) : 0;
        // +1px so sub-pixel rounding never lands just above the section
        top = Math.max(0, Math.ceil(rect.top - originTop + this._getScrollY() - getOffset(this.cfg)) + 1);

        if (c) {
            if (isFn(c.scrollTo)) {
                try { c.scrollTo({ top: top, behavior: behavior }); } catch (e) { c.scrollTop = top; }
            } else {
                c.scrollTop = top;
            }
        } else {
            try { window.scrollTo({ top: top, behavior: behavior }); }
            catch (e2) { window.scrollTo(0, top); }
        }
        return true;
    };

    ScrollHint.prototype.getActive = function () {
        if (this._activeIndex < 0) return null;
        return this.sections[this._activeIndex] || null;
    };

    // ------------------------------
    // Public API
    // ------------------------------
    function scrollhint(options) {
        // no DOM (SSR / worker): do nothing
        if (!window || !document) return null;
        return new ScrollHint(options || {});
    }

    scrollhint.version = VERSION;
    scrollhint.ScrollHint = ScrollHint;

    return scrollhint;
});
