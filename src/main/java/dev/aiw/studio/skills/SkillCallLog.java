package dev.aiw.studio.skills;

import java.util.List;

/** Every skill call in the session logs, from the skill_call_usage view. */
public interface SkillCallLog {

    /** Oldest call first. Empty when the logs hold no skill calls. */
    List<SkillCall> oldestFirst();
}
