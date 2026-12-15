(() => {
    const contents = document.getElementById("article-contents");
    const aside = contents?.closest(".journal-toc");
    const toggle = aside?.querySelector("button");
    const headings = Array.from(document.querySelectorAll(".journal-article :is(h2, h3, h4)[id]"));
    if (!aside || !headings.length) return;
    aside.hidden = false;
    aside.parentElement.classList.add("has-toc");
    const smallScreen = matchMedia("(max-width: 900px)");

    const list = contents.querySelector("ul");
    const links = headings.map(heading => {
        const item = document.createElement("li");
        item.className = `heading-level-${heading.tagName.slice(1)}`;
        const link = document.createElement("a");
        link.href = `#${encodeURIComponent(heading.id)}`;
        link.textContent = heading.textContent;
        heading.tabIndex = -1;
        link.addEventListener("click", event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            if (smallScreen.matches) toggle.setAttribute("aria-expanded", "false");
            heading.focus({preventScroll: true});
        });
        item.append(link);
        list.append(item);
        return link;
    });

    toggle.addEventListener("click", () => {
        const open = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!open));
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && smallScreen.matches && toggle.getAttribute("aria-expanded") === "true") {
            toggle.setAttribute("aria-expanded", "false");
            toggle.focus();
        }
    });

    let currentLink;
    let updatePending = false;
    function updateSection() {
        updatePending = false;
        const headingIndex = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= 100);
        const next = links[headingIndex];
        if (next === currentLink) return;
        currentLink?.removeAttribute("aria-current");
        next?.setAttribute("aria-current", "location");
        currentLink = next;
    }
    function scheduleUpdate() {
        if (updatePending) return;
        updatePending = true;
        requestAnimationFrame(updateSection);
    }
    window.addEventListener("scroll", scheduleUpdate, {passive: true});
    window.addEventListener("resize", scheduleUpdate);
    updateSection();
})();
