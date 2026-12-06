/*
----------------------------------------------------------------
Copyright (c) 2026 Faris Muhammad. All rights reserved.

    Unauthorized copying, modification, distribution, or use of
    this file, via any medium, is strictly prohibited without
    prior written permission.

- farismuhd.dev
----------------------------------------------------------------
*/

#pragma once

#include <chrono>
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include <ctime>
#include <functional>
#include <mutex>

#include <crow.h>

// PRODUCTION
// 0: Local testing / development
// 1: Production
#ifndef PRODUCTION
    #define PRODUCTION 1
#endif

#if PRODUCTION
    #define HOST "farismuhd.dev"
    #define PORT 8080
    #define SHOW_ERROR_SOURCE 0
#else
    #warning "Building in DEVELOPMENT mode (PRODUCTION = 0): HOST is localhost."
    #define HOST "localhost"
    #define PORT 8080
    #define SHOW_ERROR_SOURCE 1
#endif

#define GITHUB_USERNAME "farismuhammad17"

#define DEFAULT_LOG_WIDTH 160

inline int log_width = DEFAULT_LOG_WIDTH;

struct RequestLogger {
    struct context { std::chrono::steady_clock::time_point start; };

    inline static std::mutex mtx;
    inline static std::size_t last_visitor = 0;

    static std::string header(const crow::request& req, const char* key) {
        std::string v = req.get_header_value(key);
        return v.empty() ? "-" : v;
    }

    static std::string describe_agent(const std::string& ua) {
        auto has = [&](const char* s) { return ua.find(s) != std::string::npos; };

        static const char* bots[] = {
            "Googlebot", "bingbot", "GPTBot", "ChatGPT-User", "OAI-SearchBot",
            "ClaudeBot", "Claude-User", "PerplexityBot", "Applebot", "YandexBot",
            "DuckDuckBot", "AhrefsBot", "SemrushBot", "Bytespider",
            "facebookexternalhit", "Twitterbot", "Discordbot", "WhatsApp"
        };
        for (const char* b : bots) {
            if (has(b)) return std::string("BOT ") + b;
        }

        if (has("curl/")) return "curl";
        if (has("bot") || has("Bot") || has("spider") || has("crawl")) return "BOT (unknown)";

        std::string browser = has("Edg/") ? "Edge" : has("OPR/") ? "Opera"
                            : has("Firefox/") ? "Firefox" : has("Chrome/") ? "Chrome"
                            : has("Safari/") ? "Safari" : "Unknown";
        std::string os = has("Android") ? "Android" : (has("iPhone") || has("iPad")) ? "iOS"
                       : has("Windows") ? "Windows" : has("Mac OS") ? "macOS"
                       : has("Linux") ? "Linux" : "?";
        return browser + " / " + os;
    }

    void before_handle(crow::request&, crow::response&, context& ctx) {
        ctx.start = std::chrono::steady_clock::now();
    }

    void after_handle(crow::request& req, crow::response& res, context& ctx) {
        double ms = std::chrono::duration<double, std::milli>(
            std::chrono::steady_clock::now() - ctx.start).count();

        std::string ua = header(req, "User-Agent");
        std::string ip = req.get_header_value("CF-Connecting-IP");
        if (ip.empty()) ip = req.remote_ip_address;
        std::size_t visitor = std::hash<std::string>{}(ip + "|" + ua);

        std::string ref = req.get_header_value("Referer");
        bool external_ref = !ref.empty() && ref.find(HOST) == std::string::npos;

        std::string path = req.raw_url;
        const std::size_t path_w = log_width - 30;
        if (path.size() > path_w) path = path.substr(0, path_w - 3) + "...";

        std::ostringstream out;
        std::lock_guard<std::mutex> lock(mtx);

        if (visitor != last_visitor) {
            last_visitor = visitor;
            std::time_t now = std::time(nullptr);
            std::tm tm{};
            localtime_r(&now, &tm);

            out << std::string(log_width, '=') << '\n'
                << std::put_time(&tm, "%H:%M:%S")
                << " [" << header(req, "CF-IPCountry") << "] "
                << describe_agent(ua) << " @ " << header(req, "Host") << '\n'
                << ua.substr(0, log_width) << '\n';
        }

        out << "    " << res.code << "  "
            << std::left  << std::setw(6) << crow::method_name(req.method)
                          << std::setw(path_w) << path
            << std::right << std::fixed << std::setprecision(1)
                          << std::setw(8) << ms << "ms\n";

        if (external_ref) {
            out << "           from " << ref << '\n';
        }

        std::cerr << out.str();
    }
};

namespace fs = std::filesystem;

using App = crow::App<RequestLogger>;

crow::response serve_error_impl(
    const std::string& where,
    int code,
    const fs::path& base = {}
);

#define serve_error(...) \
    serve_error_impl(std::string(__FILE__) + ":" + std::to_string(__LINE__), __VA_ARGS__)

std::string mime_for(const fs::path& path);
crow::response serve_file(
    const crow::request& req,
    const fs::path& path,
    const std::string& mime = ""
);

void git_main(App& app);
