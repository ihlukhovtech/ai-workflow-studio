package dev.aiw.studio.skills;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** The HTTP side of GET /api/skills, no database: the order is checked in JdbcSkillCatalogTest. */
@WebMvcTest(SkillsController.class)
@Import(SkillsControllerTest.FakeCatalog.class)
class SkillsControllerTest {

    @Autowired MockMvc mvc;
    @Autowired FakeCatalog catalog;

    @BeforeEach
    void clear() {
        catalog.rows.clear();
    }

    @Test
    @Tag("SKILLS-API-2")
    void returnsTheCatalogAsAJsonArrayInTheGivenOrder() throws Exception {
        catalog.rows.addAll(List.of(
                new SkillSummary("art", Instant.parse("2026-01-05T03:04:05.678Z"), 1, 2, 3, 1),
                new SkillSummary("do", Instant.parse("2026-01-02T00:00:00Z"), 1, 0, 1, 0)));

        mvc.perform(get("/api/skills"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(content().json("""
                        [{"skillName":"art","lastCallAt":"2026-01-05T03:04:05.678Z",
                          "userCalls":1,"modelCalls":2,"calls":3,"failedCalls":1},
                         {"skillName":"do","lastCallAt":"2026-01-02T00:00:00Z",
                          "userCalls":1,"modelCalls":0,"calls":1,"failedCalls":0}]""", true));
    }

    @Test
    @Tag("SKILLS-API-3")
    void emptyCatalogIsAnEmptyArray() throws Exception {
        mvc.perform(get("/api/skills"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(content().json("[]", true));
    }

    /** Registered as a bean by @Import; the test fills it. */
    @TestConfiguration(proxyBeanMethods = false)
    static class FakeCatalog implements SkillCatalog {

        final List<SkillSummary> rows = new ArrayList<>();

        @Override
        public List<SkillSummary> lastCalledFirst() {
            return List.copyOf(rows);
        }
    }
}
