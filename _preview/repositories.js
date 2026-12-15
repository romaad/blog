async function fetchRepositories(owner) {
    const url = new URL(`https://api.github.com/users/${encodeURIComponent(owner)}/repos`);
    url.search = new URLSearchParams({type: "owner", sort: "pushed", direction: "desc", per_page: "100"});
    const signal = AbortSignal.timeout(6500);
    const repositories = [];

    for (let page = 1; ; page += 1) {
        url.searchParams.set("page", page);
        const response = await fetch(url, {credentials: "omit", signal});
        if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
        const batch = await response.json();
        if (!Array.isArray(batch)) throw new Error("GitHub did not return a repository list");
        repositories.push(...batch);
        if (batch.length < 100) return repositories;
    }
}

function repositoryRow(owner, repository) {
    const row = document.createElement("li");
    row.dataset.githubRepo = repository.name;

    const heading = document.createElement("h3");
    const link = document.createElement("a");
    link.href = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repository.name)}`;
    link.textContent = repository.name;
    heading.append(link);
    row.append(heading);

    if (repository.description) {
        const description = document.createElement("p");
        description.textContent = repository.description;
        row.append(description);
    }
    return row;
}

function selectRepositories(section, repositories) {
    const excluded = new Set(section.dataset.excludeRepos.toLowerCase().split(/\s+/));
    const includedForks = new Set(section.dataset.includeForks.toLowerCase().split(/\s+/));
    const eligible = repositories.filter(repository => {
        const name = repository.name?.toLowerCase();
        return name && !repository.private && !repository.archived && !excluded.has(name) &&
            (!repository.fork || includedForks.has(name));
    });

    // GitHub returns most recently pushed first, which also breaks fork count ties.
    const recent = eligible.slice(0, 3);
    const forked = eligible.slice(3).sort((a, b) => b.forks_count - a.forks_count).slice(0, 3);
    const toDisplay = ({name, description}) => ({name, description});
    return {recent: recent.map(toDisplay), forked: forked.map(toDisplay)};
}

function renderRepositories(section, {recent, forked}) {
    const list = section.querySelector("[data-repo-list]");
    const rows = [...recent, ...forked].map(repository => repositoryRow(section.dataset.githubOwner, repository));
    list.replaceChildren(...rows);
    list.hidden = !rows.length;
}

function readSavedRepositories(key) {
    try {
        const saved = JSON.parse(localStorage.getItem(key));
        const validList = group => Array.isArray(group) && group.every(repo => typeof repo?.name === "string");
        return validList(saved?.recent) && validList(saved?.forked) ? saved : null;
    } catch {
        return null;
    }
}

async function refreshRepositories(section) {
    const owner = section.dataset.githubOwner;
    const status = section.querySelector("[data-repo-status]");
    const message = section.querySelector("[data-repo-message]");
    const cacheKey = `portfolio-repositories:v1:${owner}`;
    const saved = readSavedRepositories(cacheKey);
    if (saved?.recent.length) {
        renderRepositories(section, saved);
        message.hidden = true;
    }

    let repositories;
    try {
        repositories = await fetchRepositories(owner);
    } catch {
        status.textContent = saved?.recent.length ? "Showing saved repositories." : "Couldn’t load repositories.";
        message.hidden = false;
        return;
    }

    const selection = selectRepositories(section, repositories);
    renderRepositories(section, selection);
    message.hidden = selection.recent.length > 0;
    status.textContent = selection.recent.length ? "" : "No public projects to show.";
    try {
        localStorage.setItem(cacheKey, JSON.stringify(selection));
    } catch {
        // The list still works when browser storage is disabled.
    }
}

const projects = document.querySelector("[data-github-owner]");
if (projects?.dataset.githubOwner) refreshRepositories(projects);
