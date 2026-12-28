package dev.aiw.studio.runs;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The hooks that can be checked, each with its new version. */
@RestController
@RequestMapping("/api/runs/hooks")
class RunHooksController {

    private final KnownHooks hooks;

    RunHooksController(KnownHooks hooks) {
        this.hooks = hooks;
    }

    /** In the order of hooks.json; without that file, an empty array. */
    @GetMapping
    List<HookVersions> list() {
        return hooks.list();
    }

    @ExceptionHandler
    ProblemDetail broken(KnownHooks.BrokenHooksJson e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, e.getMessage());
    }
}
