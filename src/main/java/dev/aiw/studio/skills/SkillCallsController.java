package dev.aiw.studio.skills;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Every skill call for the Workflow screen, which cuts periods and chains itself. */
@RestController
@RequestMapping("/api/skill-calls")
class SkillCallsController {

    private final SkillCallLog log;

    SkillCallsController(SkillCallLog log) {
        this.log = log;
    }

    /** Oldest first; an empty database gives an empty array. */
    @GetMapping
    List<SkillCall> list() {
        return log.oldestFirst();
    }
}
