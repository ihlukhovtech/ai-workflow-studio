package dev.aiw.studio.sessionlog;

import java.nio.file.Path;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Loads the session logs, prints what happened and exits: {@code ./mvnw spring-boot:run -Dspring-boot.run.profiles=load} */
@Component
@Profile("load")
class LoadCommand implements CommandLineRunner {

    private final SessionLogLoader loader;
    private final Path root;

    LoadCommand(SessionLogLoader loader, @Value("${studio.session-logs}") Path root) {
        this.loader = loader;
        this.root = root;
    }

    @Override
    public void run(String... args) {
        LoadReport r = loader.load(root);
        System.out.printf("""
                Session logs: %s
                files         %d (unreadable %d)
                lines         %d
                new events    %d
                repeated      %d
                new answers   %d
                hook lines    %d (new records %d)
                malformed     %s
                unknown tags  %s
                skipped types %s
                newest event  %s
                """, root, r.files(), r.unreadableFiles(), r.lines(), r.newEvents(), r.repeated(), r.newAnswers(),
                r.hookLines(), r.newHooks(),
                r.malformed(), r.unknownTags(), r.skipped(), r.newest());
    }
}
