const watchers = new WeakMap();

export function watchImages(frame, images = [...frame.querySelectorAll(':scope > img')]) {
    if (!images.length) return;

    watchers.get(frame)?.abort();
    const events = new AbortController();
    watchers.set(frame, events);

    let label = frame.querySelector(':scope > .image-load-status');
    function update() {
        let pending = false;
        let failed = false;
        for (const img of images) {
            const state = !img.complete ? 'loading' : img.naturalWidth ? 'ready' : 'error';
            img.dataset.imageState = state;
            pending ||= state === 'loading';
            failed ||= state === 'error';
        }
        frame.dataset.imageState = pending ? 'loading' : failed ? 'error' : 'ready';
        if (!pending && !failed) {
            label?.remove();
            label = undefined;
            return;
        }
        if (!label) {
            label = frame.ownerDocument.createElement('span');
            label.className = 'image-load-status';
            label.setAttribute('role', 'status');
            frame.append(label);
        }
        const message = pending ? '图片加载中…' : '图片暂不可用';
        if (label.textContent !== message) label.textContent = message;
    }

    for (const img of images) {
        img.addEventListener('load', update, { signal: events.signal });
        img.addEventListener('error', update, { signal: events.signal });
    }
    update();
}

if (typeof document !== 'undefined') {
    for (const frame of document.querySelectorAll('[data-image-frame]')) watchImages(frame);
}
