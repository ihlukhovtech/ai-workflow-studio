package dev.aiw.studio.sessions;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** The session list for the studio screen. A page or size that is not a number gives 400 from Spring itself. */
@RestController
class SessionController {

    static final int MAX_SIZE = 100;

    private final SessionStore store;

    SessionController(SessionStore store) {
        this.store = store;
    }

    @GetMapping("/api/sessions")
    SessionPage list(@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        if (page < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page must be 0 or more");
        }
        if (size < 1 || size > MAX_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "size must be from 1 to " + MAX_SIZE);
        }
        return store.page(page, size);
    }
}
