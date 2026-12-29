// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
package com.imagery.fleetboard;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.servlet.view.RedirectView;

@Controller
public class BoardController {
    private final Board board;

    public BoardController(Board board) { this.board = board; }

    @GetMapping(value = "/", produces = MediaType.TEXT_HTML_VALUE)
    @ResponseBody
    public String index(@RequestParam(defaultValue = "") String notice) { return board.page(notice); }

    @PostMapping("/trucks")
    public RedirectView add(@RequestParam String unit, @RequestParam(defaultValue = "") String model) {
        final String notice = board.add(unit, model) ? "Truck " + unit.trim() + " added" : "That unit is empty or already there";
        final RedirectView back = new RedirectView("/");
        back.addStaticAttribute("notice", notice);
        return back;
    }

    @GetMapping("/health")
    @ResponseBody
    public String health() { return "ok"; }
}
