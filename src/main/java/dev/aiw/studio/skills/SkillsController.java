package dev.aiw.studio.skills;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The skill catalog for the studio screen. */
@RestController
@RequestMapping("/api/skills")
class SkillsController {

    private final SkillCatalog catalog;

    SkillsController(SkillCatalog catalog) {
        this.catalog = catalog;
    }

    /** Last called first; an empty database gives an empty array. */
    @GetMapping
    List<SkillSummary> list() {
        return catalog.lastCalledFirst();
    }
}
