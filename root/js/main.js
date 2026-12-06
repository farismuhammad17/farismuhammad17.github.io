/*
----------------------------------------------------------------
Copyright (c) 2026 Faris Muhammad. All rights reserved.

    Unauthorized copying, modification, distribution, or use of
    this file, via any medium, is strictly prohibited without
    prior written permission.

- farismuhd.dev
----------------------------------------------------------------
*/

const canvas = document.getElementById('circuitCanvas');
const ctx = canvas.getContext('2d');

let accumulator = 0; // 8-bit integer state (0-255)
let isPulseActive = false;

const pages = document.querySelectorAll('.page');
const currentAddrSpan = document.getElementById('current-addr');
const SITE_NAME = 'Faris Muhammad';

function hexOf(value) {
    return '0x' + value.toString(16).padStart(2, '0').toUpperCase();
}

function urlFor(value) {
    return value === 0 ? location.pathname + location.search : '#' + hexOf(value);
}

function pageFromHash() {
    const match = /^#0x([0-9a-f]{1,2})$/i.exec(location.hash);
    return match ? parseInt(match[1], 16) : 0;
}

function goToPage(value, push) {
    accumulator = value;
    if (push) history.pushState(null, '', urlFor(value));
    triggerPulse();
}

function stepPage(delta) {
    goToPage((accumulator + delta + 256) % 256, true);
}

const MOBILE_BREAKPOINT = (typeof MOBILE_MAX_WIDTH !== 'undefined') ? MOBILE_MAX_WIDTH : 1100;
const MOBILE_HEADER_H = 116;
const OFFSCREEN_X = 5000;

function isMobile() {
    return window.innerWidth <= MOBILE_BREAKPOINT;
}

function getLayoutConfig() {
    const W = window.innerWidth;
    const unit = Math.max(38, Math.min(58, W * 0.032));
    const startX = Math.max(40, W * 0.04);

    const controlPanelStartX = Math.max(W * 0.52, startX + (unit * 6.5));

    const config = {
        mobile: false,
        startX: startX,
        startY: 100,
        stageH: 210,
        btnWidth: unit * 0.85,
        btnHeight: unit * 0.8,
        bitWidth: unit * 0.85,
        bitHeight: unit * 0.8,
        bitSpacing: unit * 0.92,
        controlPanelY: 50,
        decBtnX: controlPanelStartX,
        bitsStartX: controlPanelStartX + (unit * 0.85) + 8,
        gateWidth: unit * 1.6,
        gateHeight: unit * 0.9
    };

    if (isMobile()) {
        // Fit "[-] 8 bits [+]" (width = 9.06 * cu + 12) inside the screen, centred.
        const margin = 16;
        const cu = Math.min(48, (W - (margin * 2) - 12) / 9.06);
        const totalW = (cu * 9.06) + 12;
        const decX = Math.max(margin, (W - totalW) / 2);

        config.mobile = true;
        config.btnWidth = cu * 0.85;
        config.btnHeight = cu * 0.8;
        config.bitWidth = cu * 0.85;
        config.bitHeight = cu * 0.8;
        config.bitSpacing = cu * 0.92;
        config.controlPanelY = 64;
        config.decBtnX = decX;
        config.bitsStartX = decX + (cu * 0.85) + 8;
    }

    return config;
}

let cfg = getLayoutConfig();

function getButtonBoxes() {
    const incX = cfg.bitsStartX + (8 * cfg.bitSpacing) + 4;
    return {
        dec: { x: cfg.decBtnX, y: cfg.controlPanelY, w: cfg.btnWidth, h: cfg.btnHeight },
        inc: { x: incX,        y: cfg.controlPanelY, w: cfg.btnWidth, h: cfg.btnHeight }
    };
}

function inBox(box, x, y) {
    return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

// 0 = idle, 1 = fully hovered.
const hover = { dec: 0, inc: 0 };
const hoverTarget = { dec: 0, inc: 0 };
let hoverAnimating = false;

function animateHover() {
    let moving = false;
    for (const k of ['dec', 'inc']) {
        const d = hoverTarget[k] - hover[k];
        if (Math.abs(d) > 0.02) {
            hover[k] += d * 0.25;
            moving = true;
        } else {
            hover[k] = hoverTarget[k];
        }
    }
    render();
    if (moving) {
        requestAnimationFrame(animateHover);
    } else {
        hoverAnimating = false;
    }
}

function setHover(overDec, overInc) {
    hoverTarget.dec = overDec ? 1 : 0;
    hoverTarget.inc = overInc ? 1 : 0;
    if (!hoverAnimating) {
        hoverAnimating = true;
        requestAnimationFrame(animateHover);
    }
}

const WHITE = [255, 255, 255];
const GREEN = [0, 255, 136];
const BTN_FILL = [10, 10, 12];
const BTN_FILL_HOVER = [16, 38, 28];

function mixColor(from, to, t) {
    const c = from.map((v, i) => Math.round(v + (to[i] - v) * t));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function drawButton(box, label, h) {
    ctx.fillStyle = mixColor(BTN_FILL, BTN_FILL_HOVER, h);
    ctx.strokeStyle = mixColor(WHITE, GREEN, h);
    ctx.lineWidth = 1.5;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeRect(box.x, box.y, box.w, box.h);

    ctx.fillStyle = mixColor(WHITE, GREEN, h);
    ctx.font = '15px Courier New, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, Math.round(box.x + box.w / 2), Math.round(box.y + box.h / 2));
}

function drawCaption(box, text) {
    ctx.font = '10px Courier New, monospace';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';

    const centerX = Math.round(box.x + box.w / 2);
    const y = Math.round(box.y - 7);

    ctx.fillStyle = '#999999';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, centerX, y);

    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;

    document.documentElement.classList.toggle('is-mobile', isMobile());
    cfg = getLayoutConfig();

    const cssHeight = cfg.mobile
        ? MOBILE_HEADER_H
        : Math.max(document.body.scrollHeight, 2400);

    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(cssHeight * dpr);
    canvas.style.height = cfg.mobile ? (MOBILE_HEADER_H + 'px') : '';
    ctx.imageSmoothingEnabled = false;
    render();
}

let lastWidth = window.innerWidth;

window.addEventListener('resize', () => {
    if (cfg.mobile && isMobile() && window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    resizeCanvas();
});
window.addEventListener('scroll', render);

class Gate {
    constructor(x, y, name, logicFn, pinLayout) {
        this.x = Math.round(x);
        this.y = Math.round(y);
        this.name = name;
        this.width = Math.round(cfg.gateWidth);
        this.height = Math.round(cfg.gateHeight);
        this.logicFn = logicFn;

        this.inputs = pinLayout.inputs.map((p, index) => ({
            owner: this,
            isOutput: false,
            index: index,
            relX: p.x,
            relY: p.y,
            x: Math.round(this.x + p.x),
            y: Math.round(this.y + p.y),
            value: false
        }));

        this.outputs = pinLayout.outputs.map((p, index) => ({
            owner: this,
            isOutput: true,
            index: index,
            relX: p.x,
            relY: p.y,
            x: Math.round(this.x + p.x),
            y: Math.round(this.y + p.y),
            value: false
        }));
    }

    updatePinPositions() {
        for (const pin of this.inputs) {
            pin.x = Math.round(this.x + pin.relX);
            pin.y = Math.round(this.y + pin.relY);
        }
        for (const pin of this.outputs) {
            pin.x = Math.round(this.x + pin.relX);
            pin.y = Math.round(this.y + pin.relY);
        }
    }

    evaluate() {
        const inputValues = this.inputs.map(pin => pin.value);
        const result = this.logicFn(...inputValues);
        if (this.outputs.length > 0) {
            this.outputs[0].value = Boolean(result);
        }
    }

    draw(ctx, isActive) {
        this.updatePinPositions();

        ctx.fillStyle = '#0a0a0c';
        ctx.fillRect(this.x, this.y, this.width, this.height);

        ctx.strokeStyle = isActive ? '#ffffff' : '#33333b';
        ctx.lineWidth = 1;
        ctx.strokeRect(this.x, this.y, this.width, this.height);

        ctx.fillStyle = isActive ? '#ffffff' : '#666677';
        ctx.font = '11px Courier New, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.name, Math.round(this.x + this.width / 2), Math.round(this.y + this.height / 2));
    }
}

function drawOrthogonalWire(ctx, points, isActive) {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(Math.round(points[0].x), Math.round(points[0].y));
    for (let i = 1; i < points.length; i++) {
        ctx.lineTo(Math.round(points[i].x), Math.round(points[i].y));
    }
    ctx.strokeStyle = isActive ? '#00ff88' : '#22222b';
    ctx.lineWidth = isActive ? 2 : 1;
    ctx.stroke();
}

// Only [-] and [+] change the value. The bit boxes are display-only.
canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const box = getButtonBoxes();

    if (inBox(box.dec, mouseX, mouseY)) {
        stepPage(-1);
    } else if (inBox(box.inc, mouseX, mouseY)) {
        stepPage(1);
    }
});

document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return;

    if (e.key === 'ArrowLeft') {
        stepPage(-1);
    } else if (e.key === 'ArrowRight') {
        stepPage(1);
    } else {
        return;
    }
    e.preventDefault();
});

window.addEventListener('popstate', () => goToPage(pageFromHash(), false));

const navHint = document.getElementById('navHint');
if (navHint) {
    navHint.addEventListener('click', () => {
        navHint.hidden = true;
    });
}

// Hover (mouse only, so a tap on a phone never leaves a button stuck highlighted)
canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const box = getButtonBoxes();
    const overDec = inBox(box.dec, mouseX, mouseY);
    const overInc = inBox(box.inc, mouseX, mouseY);

    canvas.style.cursor = (overDec || overInc) ? 'pointer' : '';
    if ((overDec ? 1 : 0) !== hoverTarget.dec || (overInc ? 1 : 0) !== hoverTarget.inc) {
        setHover(overDec, overInc);
    }
});

canvas.addEventListener('pointerleave', () => {
    canvas.style.cursor = '';
    setHover(false, false);
});

function triggerPulse() {
    isPulseActive = true;
    updateUIState();
    setTimeout(() => {
        isPulseActive = false;
        render();
    }, 150);
}

function updateTitle(activeFound) {
    if (accumulator === 0) {
        document.title = SITE_NAME;
        return;
    }

    const active = document.querySelector(`.page[data-page="${accumulator}"]`);
    const heading = activeFound && active ? active.querySelector('h2') : null;
    const name = heading ? heading.textContent.trim() : hexOf(accumulator);
    document.title = `${name} · ${SITE_NAME}`;
}

function updateUIState() {
    const hexVal = hexOf(accumulator);

    let activeFound = false;
    pages.forEach(page => {
        const pageNum = page.getAttribute('data-page');
        if (pageNum == accumulator.toString()) {
            page.classList.add('active');
            activeFound = true;
        } else if (pageNum !== 'default') {
            page.classList.remove('active');
        }
    });

    const defaultPage = document.querySelector('.page[data-page="default"]');
    if (defaultPage) {
        if (!activeFound) {
            defaultPage.classList.add('active');
            if (currentAddrSpan) currentAddrSpan.textContent = hexVal;
        } else {
            defaultPage.classList.remove('active');
        }
    }

    updateTitle(activeFound);
    render();
}

function render() {
    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.scale(dpr, dpr);

    const decBtn = { x: cfg.decBtnX, y: cfg.controlPanelY, w: cfg.btnWidth, h: cfg.btnHeight };
    const bits = Array.from({length: 8}, (_, i) => ({
        x: cfg.bitsStartX + (i * cfg.bitSpacing),
        y: cfg.controlPanelY,
        w: cfg.bitWidth,
        h: cfg.bitHeight
    }));

    const incBtnX = cfg.bitsStartX + (8 * cfg.bitSpacing) + 4;
    const incBtn = { x: incBtnX, y: cfg.controlPanelY, w: cfg.btnWidth, h: cfg.btnHeight };

    drawButton(decBtn, '-', hover.dec);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) {
        const box = bits[i];
        const bitVal = (accumulator >> (7 - i)) & 1;

        ctx.fillStyle = '#0a0a0c';
        ctx.strokeStyle = '#33333b';
        ctx.lineWidth = 1;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.strokeRect(box.x, box.y, box.w, box.h);

        ctx.fillStyle = bitVal ? '#00ff88' : '#777788';
        ctx.font = '14px Courier New, monospace';
        ctx.fillText(bitVal.toString(), Math.round(box.x + box.w/2), Math.round(box.y + box.h/2));
    }

    drawButton(incBtn, '+', hover.inc);

    ctx.fillStyle = '#888899';
    ctx.font = '12px Courier New, monospace';
    const hexStr = '0x' + accumulator.toString(16).padStart(2, '0').toUpperCase();
    const valueLabel = `${cfg.mobile ? '' : '= '}${accumulator} (${hexStr})`;
    if (cfg.mobile) {
        ctx.textAlign = 'right';
        ctx.fillText(valueLabel, incBtn.x + incBtn.w, 34);
    } else {
        ctx.textAlign = 'left';
        ctx.fillText(valueLabel, incBtn.x + incBtn.w + 10, incBtn.y + incBtn.h / 2);
    }
    ctx.textAlign = 'left';

    // On mobile the whole circuit is drawn far outside the canvas:
    // it still runs identically, it just can't be seen.
    if (cfg.mobile) {
        ctx.translate(-OFFSCREEN_X, 0);
    }

    const startX = cfg.startX;
    const startY = cfg.startY;
    const stageH = cfg.stageH;
    let currentCin = false;

    for (let i = 0; i < 8; i++) {
        const bitA = ((accumulator >> i) & 1) === 1;
        const bitB = (i === 0 && isPulseActive);

        const sy = startY + (i * stageH);
        const gw = cfg.gateWidth;
        const gh = cfg.gateHeight;

        const xor1 = new Gate(startX + (gw * 1.3), sy, 'XOR', (a,b)=>Boolean(a)!==Boolean(b), {
            inputs: [{x:0, y:gh*0.3}, {x:0, y:gh*0.7}], outputs: [{x:gw, y:gh*0.5}]
        });

        // Top Block: Second XOR (Produces Sum S)
        const xor2 = new Gate(startX + (gw * 3.4), sy - (gh * 0.9), 'XOR', (a,b)=>Boolean(a)!==Boolean(b), {
            inputs: [{x:0, y:gh*0.3}, {x:0, y:gh*0.7}], outputs: [{x:gw, y:gh*0.5}]
        });

        // Middle Block: Top AND
        const and1 = new Gate(startX + (gw * 3.4), sy + (gh * 0.5), 'AND', (a,b)=>a&&b, {
            inputs: [{x:0, y:gh*0.3}, {x:0, y:gh*0.7}], outputs: [{x:gw, y:gh*0.5}]
        });

        // Bottom Block: Bottom AND
        const and2 = new Gate(startX + (gw * 3.4), sy + (gh * 1.9), 'AND', (a,b)=>a&&b, {
            inputs: [{x:0, y:gh*0.3}, {x:0, y:gh*0.7}], outputs: [{x:gw, y:gh*0.5}]
        });

        // OR gate (right, aligned with the two AND gates)
        const orGate = new Gate(startX + (gw * 5.2), sy + (gh * 1.2), 'OR', (a,b)=>a||b, {
            inputs: [{x:0, y:gh*0.3}, {x:0, y:gh*0.7}], outputs: [{x:gw, y:gh*0.5}]
        });

        // Full Adder Logic Evaluation
        xor1.inputs[0].value = bitA;
        xor1.inputs[1].value = bitB;
        xor1.evaluate();

        and2.inputs[0].value = bitA;
        and2.inputs[1].value = bitB;
        and2.evaluate();

        xor2.inputs[0].value = xor1.outputs[0].value;
        xor2.inputs[1].value = currentCin;
        xor2.evaluate();

        and1.inputs[0].value = xor1.outputs[0].value;
        and1.inputs[1].value = currentCin;
        and1.evaluate();

        orGate.inputs[0].value = and1.outputs[0].value;
        orGate.inputs[1].value = and2.outputs[0].value;
        orGate.evaluate();

        const targetBox = bits[7 - i];
        const bitTopX = targetBox.x + (targetBox.w / 2);
        const bitTopY = targetBox.y;
        const bitBottomY = targetBox.y + targetBox.h;

        const leftBusX = startX - 24 - (i * 5);

        // Wiring A & B to XOR1
        drawOrthogonalWire(ctx, [
            {x: bitTopX, y: bitTopY},
            {x: bitTopX, y: bitTopY - 20 - (i * 3)},
            {x: leftBusX, y: bitTopY - 20 - (i * 3)},
            {x: leftBusX, y: sy + (gh*0.3)},
            {x: xor1.x, y: xor1.inputs[0].y}
        ], bitA);

        drawOrthogonalWire(ctx, [
            {x: leftBusX, y: sy + (gh*0.7)},
            {x: xor1.x, y: xor1.inputs[1].y}
        ], bitB);

        // Wiring A & B to Bottom AND (and2)
        drawOrthogonalWire(ctx, [
            {x: leftBusX, y: sy + (gh*0.3)},
            {x: startX + (gw * 0.5), y: sy + (gh*0.3)},
            {x: startX + (gw * 0.5), y: and2.inputs[0].y},
            {x: and2.x, y: and2.inputs[0].y}
        ], bitA);

        drawOrthogonalWire(ctx, [
            {x: startX + (gw * 0.7), y: sy + (gh*0.7)},
            {x: startX + (gw * 0.7), y: and2.inputs[1].y},
            {x: and2.x, y: and2.inputs[1].y}
        ], bitB);

        // XOR1 output splitting to XOR2 (top) and AND1 (middle) inputs
        const xorOut = xor1.outputs[0];
        const branchX = xor1.x + xor1.width + 15;

        drawOrthogonalWire(ctx, [
            { x: xorOut.x, y: xorOut.y },
            { x: branchX, y: xorOut.y }
        ], xorOut.value);

        drawOrthogonalWire(ctx, [
            { x: branchX, y: xorOut.y },
            { x: branchX, y: xor2.inputs[0].y },
            { x: xor2.inputs[0].x, y: xor2.inputs[0].y }
        ], xorOut.value);

        drawOrthogonalWire(ctx, [
            { x: branchX, y: xorOut.y },
            { x: branchX, y: and1.inputs[0].y },
            { x: and1.inputs[0].x, y: and1.inputs[0].y }
        ], xorOut.value);

        // C_in routing into both XOR2 and AND1
        if (i > 0) {
            const cinBusX = xor1.x - 12;
            const cinSourceY = sy - (gh * 1.3);

            drawOrthogonalWire(ctx, [
                { x: cinBusX, y: cinSourceY },
                { x: cinBusX, y: and1.inputs[1].y }
            ], currentCin);

            drawOrthogonalWire(ctx, [
                { x: cinBusX, y: xor2.inputs[1].y },
                { x: xor2.inputs[1].x, y: xor2.inputs[1].y }
            ], currentCin);

            drawOrthogonalWire(ctx, [
                { x: cinBusX, y: and1.inputs[1].y },
                { x: and1.inputs[1].x, y: and1.inputs[1].y }
            ], currentCin);
        }

        // Wiring AND outputs to OR inputs
        drawOrthogonalWire(ctx, [
            {x: and1.outputs[0].x, y: and1.outputs[0].y},
            {x: startX + (gw * 4.6), y: and1.outputs[0].y},
            {x: startX + (gw * 4.6), y: orGate.inputs[0].y},
            {x: orGate.x, y: orGate.inputs[0].y}
        ], and1.outputs[0].value);

        drawOrthogonalWire(ctx, [
            {x: and2.outputs[0].x, y: and2.outputs[0].y},
            {x: startX + (gw * 4.6), y: and2.outputs[0].y},
            {x: startX + (gw * 4.6), y: orGate.inputs[1].y},
            {x: orGate.x, y: orGate.inputs[1].y}
        ], and2.outputs[0].value);

        // Route Sum output from XOR2 (top) to the right bus
        const busOffsetIndex = (7 - i);
        const rightBusX = startX + (gw * 7) + (busOffsetIndex * 7);

        drawOrthogonalWire(ctx, [
            {x: xor2.outputs[0].x, y: xor2.outputs[0].y},
            {x: rightBusX, y: xor2.outputs[0].y},
            {x: rightBusX, y: bitBottomY + 10 + (busOffsetIndex * 4)},
            {x: bitTopX, y: bitBottomY + 10 + (busOffsetIndex * 4)},
            {x: bitTopX, y: bitBottomY}
        ], xor2.outputs[0].value);

        // Draw blocks
        xor1.draw(ctx, bitA || bitB);
        xor2.draw(ctx, xor2.outputs[0].value);
        and1.draw(ctx, and1.outputs[0].value);
        and2.draw(ctx, and2.outputs[0].value);
        orGate.draw(ctx, orGate.outputs[0].value);

        // Cascade C_out to next stage's C_in
        currentCin = orGate.outputs[0].value;
        if (i < 7) {
            const carryOutX = orGate.outputs[0].x;
            const dropX = xor1.x - 12;
            const clearRightX = startX + (gw * 6.7);
            const dropY = sy + stageH - (gh * 1.3);

            drawOrthogonalWire(ctx, [
                {x: carryOutX, y: orGate.outputs[0].y},
                {x: clearRightX, y: orGate.outputs[0].y},
                {x: clearRightX, y: dropY},
                {x: dropX, y: dropY}
            ], currentCin);
        }
    }

    if (cfg.mobile) {
        ctx.translate(OFFSCREEN_X, 0);
    }
    drawCaption(decBtn, 'PREV');
    drawCaption(incBtn, 'NEXT');

    ctx.restore();
}

accumulator = pageFromHash();
resizeCanvas();
updateUIState();
