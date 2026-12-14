/*
----------------------------------------------------------------
Copyright (c) 2026 Faris Muhammad. All rights reserved.

    Unauthorized copying, modification, distribution, or use of
    this file, via any medium, is strictly prohibited without
    prior written permission.

- farismuhd.dev
----------------------------------------------------------------
*/

#include <algorithm>
#include <cctype>
#include <chrono>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <map>
#include <memory>
#include <mutex>
#include <sstream>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

#include <fcntl.h>
#include <spawn.h>
#include <sys/wait.h>
#include <unistd.h>

#include "farismuhd.h"

namespace fs = std::filesystem;

extern char** environ;

using Replacements = std::vector<std::pair<std::string, std::string>>;

static std::string git_read_file(const fs::path& path) {
    std::ifstream file(path);
    if (!file) return "";

    std::ostringstream buffer;
    buffer << file.rdbuf();
    return buffer.str();
}

static std::string git_html_escape(const std::string& input) {
    std::string output;

    for (char c : input) {
        switch (c) {
            case '&':  output += "&amp;";  break;
            case '<':  output += "&lt;";   break;
            case '>':  output += "&gt;";   break;
            case '"':  output += "&quot;"; break;
            case '\'': output += "&#39;";  break;
            default:   output += c;        break;
        }
    }

    return output;
}

static std::string git_url_escape(const std::string& input) {
    static const char hex[] = "0123456789abcdef";
    std::string output;

    for (unsigned char c : input) {
        bool safe = (c >= 'a' && c <= 'z') ||
                    (c >= 'A' && c <= 'Z') ||
                    (c >= '0' && c <= '9') ||
                    c == '-' || c == '_' || c == '.' || c == '/' || c == '~';

        if (safe) {
            output += static_cast<char>(c);
        } else {
            output += '%';
            output += hex[c >> 4];
            output += hex[c & 15];
        }
    }

    return output;
}

static void git_replace_all(std::string& text, const std::string& from, const std::string& to) {
    std::size_t pos = 0;

    while ((pos = text.find(from, pos)) != std::string::npos) {
        text.replace(pos, from.size(), to);
        pos += to.size();
    }
}

static std::string git_render_template(const fs::path& path, const Replacements& values) {
    std::string text = git_read_file(path);

    for (const auto& [from, to] : values)
        git_replace_all(text, from, to);

    return text;
}

static crow::response git_html_response(const std::string& body) {
    crow::response response(body);
    response.code = 200;
    response.set_header("Content-Type", "text/html; charset=utf-8");
    return response;
}

static bool git_safe_project(const std::string& project) {
    return !project.empty() &&
           project.find("..") == std::string::npos &&
           project.find('/') == std::string::npos &&
           project.find('\\') == std::string::npos;
}

static bool git_safe_relative_path(const std::string& path) {
    if (path.empty()) return true;

    fs::path relative(path);
    if (relative.is_absolute()) return false;

    for (const fs::path& part : relative)
        if (part == "..") return false;

    return true;
}

static std::string git_project_name(const std::string& project) {
    if (project.size() > 4 && project.compare(project.size() - 4, 4, ".git") == 0)
        return project.substr(0, project.size() - 4);

    return project;
}

static std::string git_query_string(const crow::request& req) {
    std::size_t pos = req.raw_url.find('?');
    return pos == std::string::npos ? "" : req.raw_url.substr(pos + 1);
}

static std::string git_breadcrumb_item(
    const std::string& item_template,
    const std::string& href,
    const std::string& name,
    const std::string& separator = " / "
) {
    std::string item = item_template;
    git_replace_all(item, "{{HREF}}", href);
    git_replace_all(item, "{{NAME}}", git_html_escape(name));
    git_replace_all(item, "{{SEPARATOR}}", separator);
    return item;
}

static std::string git_build_breadcrumb(
    const std::string& project,
    const fs::path& relative,
    bool is_file
) {
    std::string item_template = git_read_file("git/templates/breadcrumb-item.html");
    std::string base = "/repo/" + git_url_escape(project);
    std::string result = git_breadcrumb_item(item_template, base, project);

    fs::path directory = is_file ? relative.parent_path() : relative;
    fs::path current;

    for (const fs::path& part : directory) {
        current /= part;
        result += git_breadcrumb_item(
            item_template,
            base + "/" + git_url_escape(current.generic_string()),
            part.string()
        );
    }

    if (is_file) {
        result += git_breadcrumb_item(
            item_template,
            base + "/" + git_url_escape(relative.generic_string()),
            relative.filename().string(),
            ""
        );
    }

    return result;
}

struct GitRepo {
    std::string name;
    std::string owner;
    std::string repo;
    std::string branch;
};

struct GitEntry {
    bool is_dir;
    long size;
};

struct GitTree {
    std::map<std::string, GitEntry> entries;
    std::chrono::steady_clock::time_point fetched;
};

static constexpr auto GIT_TREE_TTL = std::chrono::minutes(10);
static constexpr long GIT_MAX_VIEW_SIZE = 2 * 1024 * 1024;

static bool git_find_repo(const std::string& name, GitRepo& found) {
    if (name.empty() || name.size() > 100 || name == "." || name == "..") return false;

    for (unsigned char c : name)
        if (!std::isalnum(c) && c != '-' && c != '_' && c != '.') return false;

    found = {name, GITHUB_USERNAME, name, "HEAD"};
    return true;
}

static bool git_fetch(const std::string& url, std::string& body, bool api) {
    std::vector<std::string> args = {
        "curl", "-s", "-L", "--fail", "--compressed",
        "--max-time", "15", "--max-filesize", "50000000",
        "-A", "farismuhd.dev"
    };

    if (api) {
        args.push_back("-H");
        args.push_back("Accept: application/vnd.github+json");

        const char* token = std::getenv("GITHUB_TOKEN");
        if (token && *token) {
            args.push_back("-H");
            args.push_back(std::string("Authorization: Bearer ") + token);
        }
    }

    args.push_back(url);

    std::vector<char*> argv;
    for (std::string& arg : args) argv.push_back(arg.data());
    argv.push_back(nullptr);

    int pipe_fds[2];
    if (pipe(pipe_fds) != 0) return false;

    posix_spawn_file_actions_t actions;
    posix_spawn_file_actions_init(&actions);
    posix_spawn_file_actions_adddup2(&actions, pipe_fds[1], STDOUT_FILENO);
    posix_spawn_file_actions_addclose(&actions, pipe_fds[0]);
    posix_spawn_file_actions_addclose(&actions, pipe_fds[1]);
    posix_spawn_file_actions_addopen(&actions, STDERR_FILENO, "/dev/null", O_WRONLY, 0);

    pid_t pid;
    int spawned = posix_spawnp(&pid, "curl", &actions, nullptr, argv.data(), environ);
    posix_spawn_file_actions_destroy(&actions);
    close(pipe_fds[1]);

    if (spawned != 0) {
        close(pipe_fds[0]);
        return false;
    }

    body.clear();
    char buffer[65536];
    ssize_t count;
    while ((count = read(pipe_fds[0], buffer, sizeof(buffer))) > 0)
        body.append(buffer, static_cast<std::size_t>(count));
    close(pipe_fds[0]);

    int status = 0;
    waitpid(pid, &status, 0);
    return WIFEXITED(status) && WEXITSTATUS(status) == 0;
}

static std::string git_raw_url(const GitRepo& repo, const std::string& path) {
    return "https://raw.githubusercontent.com/" + repo.owner + "/" + repo.repo + "/" +
           git_url_escape(repo.branch) + "/" + git_url_escape(path);
}

static std::shared_ptr<const GitTree> git_load_tree(const GitRepo& repo) {
    static std::mutex mutex;
    static std::unordered_map<std::string, std::shared_ptr<const GitTree>> cache;
    static std::unordered_map<std::string, std::chrono::steady_clock::time_point> misses;

    const std::string key = repo.owner + "/" + repo.repo + "@" + repo.branch;
    std::shared_ptr<const GitTree> cached;

    {
        std::lock_guard<std::mutex> lock(mutex);
        auto it = cache.find(key);
        if (it != cache.end()) cached = it->second;
    }

    if (cached && std::chrono::steady_clock::now() - cached->fetched < GIT_TREE_TTL) return cached;

    {
        std::lock_guard<std::mutex> lock(mutex);
        auto miss = misses.find(key);
        if (!cached && miss != misses.end() && std::chrono::steady_clock::now() - miss->second < GIT_TREE_TTL)
            return nullptr;
    }

    std::string body;
    std::string url = "https://api.github.com/repos/" + repo.owner + "/" + repo.repo +
                      "/git/trees/" + git_url_escape(repo.branch) + "?recursive=1";
    crow::json::rvalue json;
    if (git_fetch(url, body, true)) json = crow::json::load(body);

    if (!json || !json.has("tree")) {
        std::lock_guard<std::mutex> lock(mutex);
        if (misses.size() > 1000) misses.clear();
        if (!cached) misses[key] = std::chrono::steady_clock::now();
        return cached;
    }

    auto tree = std::make_shared<GitTree>();
    tree->fetched = std::chrono::steady_clock::now();

    for (const crow::json::rvalue& item : json["tree"]) {
        if (!item.has("path") || !item.has("type")) continue;

        std::string type = item["type"].s();
        if (type != "blob" && type != "tree") continue;

        long size = item.has("size") ? static_cast<long>(item["size"].i()) : 0;
        tree->entries[item["path"].s()] = {type == "tree", size};
    }

    std::lock_guard<std::mutex> lock(mutex);
    cache[key] = tree;
    return tree;
}

static std::vector<std::pair<std::string, GitEntry>> git_children(
    const GitTree& tree,
    const std::string& directory
) {
    std::vector<std::pair<std::string, GitEntry>> children;
    const std::string prefix = directory.empty() ? "" : directory + "/";

    for (auto it = tree.entries.lower_bound(prefix); it != tree.entries.end(); ++it) {
        if (it->first.compare(0, prefix.size(), prefix) != 0) break;

        std::string name = it->first.substr(prefix.size());
        if (name.empty() || name.find('/') != std::string::npos || name[0] == '.') continue;

        children.emplace_back(name, it->second);
    }

    std::sort(children.begin(), children.end(), [](const auto& a, const auto& b) {
        if (a.second.is_dir != b.second.is_dir) return a.second.is_dir;
        return a.first < b.first;
    });

    return children;
}

static std::string git_find_readme(const std::vector<std::pair<std::string, GitEntry>>& children) {
    static const std::string names[] = {
        "README.md", "README.MD", "readme.md", "README", "readme", "README.txt"
    };

    for (const std::string& name : names)
        for (const auto& [child, entry] : children)
            if (!entry.is_dir && child == name) return name;

    return "";
}

static std::string git_file_rows(
    const std::vector<std::pair<std::string, GitEntry>>& children,
    const std::string& project,
    const std::string& relative_directory
) {
    std::string row_template = git_read_file("git/templates/file-row.html");
    std::string base = "/repo/" + git_url_escape(project);
    std::string rows;

    auto add_row = [&](const std::string& icon, const std::string& href,
                       const std::string& name, const std::string& type) {
        std::string row = row_template;
        git_replace_all(row, "{{ICON_CLASS}}", icon);
        git_replace_all(row, "{{HREF}}", href);
        git_replace_all(row, "{{NAME}}", name);
        git_replace_all(row, "{{TYPE}}", type);
        rows += row;
    };

    if (!relative_directory.empty()) {
        fs::path parent = fs::path(relative_directory).parent_path();

        std::string href = base;
        if (!parent.empty()) href += "/" + git_url_escape(parent.generic_string());

        add_row("folder-icon", href, "..", "Parent directory");
    }

    for (const auto& [name, entry] : children) {
        std::string relative_name = relative_directory.empty() ? name : relative_directory + "/" + name;

        add_row(entry.is_dir ? "folder-icon" : "document-icon",
                base + "/" + git_url_escape(relative_name),
                git_html_escape(name),
                entry.is_dir ? "Directory" : "File");
    }

    return rows;
}

static crow::response git_redirect(const std::string& location, int code = 302) {
    crow::response res(code);
    res.set_header("Location", location);
    return res;
}

static crow::response git_project(const std::string& project, const std::string& requested) {
    if (!git_safe_project(project)) return serve_error(400);
    if (!git_safe_relative_path(requested)) return serve_error(403);

    GitRepo repo;
    if (!git_find_repo(project, repo)) return serve_error(404);

    std::string relative = fs::path(requested).lexically_normal().generic_string();
    while (!relative.empty() && relative.back() == '/') relative.pop_back();
    if (relative == ".") relative.clear();

    std::shared_ptr<const GitTree> tree = git_load_tree(repo);
    if (!tree) return serve_error(404);

    auto found = tree->entries.find(relative);
    bool is_dir = relative.empty() || (found != tree->entries.end() && found->second.is_dir);
    if (!is_dir && found == tree->entries.end()) return serve_error(404);

    std::string page = git_read_file("git/project.html");
    if (page.empty()) return serve_error(404);

    if (is_dir) {
        auto children = git_children(*tree, relative);
        std::string rows = git_file_rows(children, repo.name, relative);

        std::string readme_html;
        std::string readme = git_find_readme(children);
        std::string readme_text;

        if (!readme.empty() &&
            git_fetch(git_raw_url(repo, relative.empty() ? readme : relative + "/" + readme), readme_text, false)) {
            readme_html = git_render_template(
                "git/templates/readme.html",
                {{"{{README_CONTENT}}", git_html_escape(readme_text)}});
        }

        std::string view = git_render_template(
            "git/templates/directory.html",
            {{"{{FILE_ROWS}}", rows}, {"{{README_HTML}}", readme_html}});

        git_replace_all(page, "{{PROJECT_NAME}}", git_html_escape(repo.name));
        git_replace_all(page, "{{BREADCRUMB}}", git_build_breadcrumb(repo.name, fs::path(relative), false));
        git_replace_all(page, "{{VIEW_HTML}}", view);

        return git_html_response(page);
    }

    std::string raw_url = git_raw_url(repo, relative);
    if (found->second.size > GIT_MAX_VIEW_SIZE) return git_redirect(raw_url);

    std::string content;
    if (!git_fetch(raw_url, content, false)) return serve_error(502);

    if (content.find('\0') != std::string::npos) {
        crow::response res(content);
        res.code = 200;
        res.set_header("Content-Type", mime_for(fs::path(relative)));
        return res;
    }

    std::string view = git_render_template(
        "git/templates/file.html",
        {{"{{FILENAME}}", git_html_escape(fs::path(relative).filename().string())},
         {"{{FILE_CONTENT}}", git_html_escape(content)}});

    git_replace_all(page, "{{PROJECT_NAME}}", git_html_escape(repo.name));
    git_replace_all(page, "{{BREADCRUMB}}", git_build_breadcrumb(repo.name, fs::path(relative), true));
    git_replace_all(page, "{{VIEW_HTML}}", view);

    return git_html_response(page);
}

static crow::response redirect_to_github(
    const crow::request& req,
    const std::string& project,
    const std::string& endpoint
) {
    std::string clean_project = git_project_name(project);
    if (!git_safe_project(clean_project)) return serve_error(400);

    std::string target = "https://github.com/" GITHUB_USERNAME "/" + clean_project + ".git/" + endpoint;
    std::string query = git_query_string(req);
    if (!query.empty()) {
        target += "?" + query;
    }

    crow::response res(307);
    res.set_header("Location", target);
    return res;
}

void git_main(App& app) {
    CROW_ROUTE(app, "/repo/<string>/info/refs")
    .methods(crow::HTTPMethod::GET)
    ([](const crow::request& req, const std::string& project) {
        return redirect_to_github(req, project, "info/refs");
    });

    CROW_ROUTE(app, "/repo/<string>/git-upload-pack")
    .methods(crow::HTTPMethod::POST)
    ([](const crow::request& req, const std::string& project) {
        return redirect_to_github(req, project, "git-upload-pack");
    });

    CROW_ROUTE(app, "/repo/<string>/git-receive-pack")
    .methods(crow::HTTPMethod::POST)
    ([](const crow::request& req, const std::string& project) {
        return redirect_to_github(req, project, "git-receive-pack");
    });

    CROW_ROUTE(app, "/repo/<path>")
    ([](const std::string& requested) {
        fs::path path(requested);
        if (path.empty()) return serve_error(404);

        std::string project = path.begin()->string();
        if (!git_safe_project(project)) return serve_error(400);

        fs::path remaining;

        bool first = true;
        for (const fs::path& part : path) {
            if (first) {
                first = false;
                continue;
            }

            remaining /= part;
        }

        return git_project(
            project,
            remaining.empty() ? "" : remaining.generic_string()
        );
    });

    CROW_ROUTE(app, "/repo")
    ([](const crow::request& req) {
        fs::path index = fs::path("git") / "index.html";
        if (!fs::is_regular_file(index)) return serve_error(404);
        return serve_file(req, index);
    });
}
