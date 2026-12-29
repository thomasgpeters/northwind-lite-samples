// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: GPL-2.0-only
// Linked with Wt: distributed under GPL-2.0-only with the OpenSSL exception (see LICENSE and NOTICE).
#include "ThemePicker.h"

#include <Wt/WApplication.h>
#include <Wt/Http/Cookie.h>
#include <Wt/WEnvironment.h>

#include <chrono>

#include <string>

namespace {
struct Theme { const char* label; const char* file; const char* bootstrapMode; };
const Theme kThemes[] = {
    {"Base", "base", "light"},
    {"Light", "light", "light"},
    {"Dark", "dark", "dark"},
    {"Colorful", "colorful", "light"},
};
constexpr int kThemeCount = sizeof(kThemes) / sizeof(kThemes[0]);
const char* kCookie = "fleetboard-theme";
} // namespace

ThemePicker::ThemePicker() {
    addStyleClass("form-select form-select-sm board-theme");
    setToolTip("Theme");
    for (const auto& theme : kThemes) addItem(theme.label);

    int chosen = 0;
    if (const std::string* saved = Wt::WApplication::instance()->environment().getCookie(kCookie)) {
        for (int i = 0; i < kThemeCount; ++i)
            if (*saved == kThemes[i].file) chosen = i;
    }
    setCurrentIndex(chosen);
    changed().connect([this] { apply(currentIndex()); });
    apply(chosen);
}

void ThemePicker::apply(int index) {
    if (index < 0 || index >= kThemeCount) return;
    const Theme& theme = kThemes[index];
    auto* app = Wt::WApplication::instance();
    Wt::Http::Cookie cookie(kCookie, theme.file, std::chrono::hours(24 * 365));
    cookie.setSameSite(Wt::Http::Cookie::SameSite::Lax);
    app->setCookie(cookie);
    app->doJavaScript(
        std::string("(function(){var l=document.getElementById('board-theme');"
                    "if(!l){l=document.createElement('link');l.id='board-theme';l.rel='stylesheet';"
                    "document.head.appendChild(l);}l.href='css/themes/") + theme.file + ".css';"
        "document.documentElement.setAttribute('data-bs-theme','" + theme.bootstrapMode + "');})();");
}
