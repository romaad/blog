for (const block of document.querySelectorAll(".language-yaml.highlighter-rouge")) {
    const code = block.querySelector("pre code");
    if (!code || !navigator.clipboard) continue;

    const toolbar = document.createElement("div");
    toolbar.className = "yaml-toolbar";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Copy YAML";
    const status = document.createElement("span");
    status.setAttribute("role", "status");
    toolbar.append(status, button);
    block.before(toolbar);

    button.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(code.textContent);
            status.textContent = "Copied";
        } catch {
            status.textContent = "Couldn’t copy";
        }
    });
}
