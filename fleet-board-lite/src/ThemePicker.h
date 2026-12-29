// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: GPL-2.0-only
// Linked with Wt: distributed under GPL-2.0-only with the OpenSSL exception (see LICENSE and NOTICE).
#pragma once

#include <Wt/WComboBox.h>

// Switches the look of the board: base, light, dark or colorful. Each theme is one file of colors
// in docroot/css/themes; the layout never changes. The choice is kept in a cookie.
class ThemePicker : public Wt::WComboBox {
public:
    ThemePicker();

private:
    void apply(int index);
};
