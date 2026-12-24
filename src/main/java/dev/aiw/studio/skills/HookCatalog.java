package dev.aiw.studio.skills;

import java.util.List;

/** The hooks seen in the session logs, from the hook_catalog view. */
public interface HookCatalog {

    /** Most errors first, then last seen first. Empty when the logs hold no hooks. */
    List<HookSummary> mostErrorsFirst();
}
