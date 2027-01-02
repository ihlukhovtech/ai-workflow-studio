package dev.aiw.studio.runs;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The verdict on one edit of a skill. Read only: the verdict comes from the files and nobody can set it. */
@RestController
@RequestMapping("/api/runs/checks")
class RunChecksController {

    private final CheckFiles checks;

    RunChecksController(CheckFiles checks) {
        this.checks = checks;
    }

    @GetMapping("/{check}")
    CheckResult check(@PathVariable String check) {
        return checks.read(check).orElseThrow(() -> new NoSuchCheck(check));
    }

    @ExceptionHandler
    ProblemDetail missing(NoSuchCheck e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler
    ProblemDetail broken(CheckFiles.BrokenCheckFile e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, e.getMessage());
    }

    private static class NoSuchCheck extends RuntimeException {

        NoSuchCheck(String check) {
            super("There is no check \"" + check + "\" in the studio home.");
        }
    }
}
