package dev.aiw.studio.skills;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The hook catalog for the studio screen. */
@RestController
@RequestMapping("/api/hooks")
class HooksController {

    private final HookCatalog catalog;

    HooksController(HookCatalog catalog) {
        this.catalog = catalog;
    }

    /** Most errors first; an empty database gives an empty array. */
    @GetMapping
    List<HookSummary> list() {
        return catalog.mostErrorsFirst();
    }
}
