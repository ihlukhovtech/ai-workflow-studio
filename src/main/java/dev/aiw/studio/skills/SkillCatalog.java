package dev.aiw.studio.skills;

import java.util.List;

/** The skills seen in the session logs, from the skill_catalog view. */
public interface SkillCatalog {

    /** Last called first, then by name. Empty when nothing was called. */
    List<SkillSummary> lastCalledFirst();
}
