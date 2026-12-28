package dev.aiw.studio.runs;

import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Lets in only this computer's own studio page and local programs (ADR 0004). server.address keeps the network out;
 * this filter keeps out a foreign page open in the owner's browser, which reaches 127.0.0.1 as easily as the studio.
 * It guards every address of the server, not only this module's.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class LocalRequestsOnly extends OncePerRequestFilter {

    private static final Set<String> LOCAL_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (isLocal(request.getServerName()) && fromLocalPage(request.getHeader(HttpHeaders.ORIGIN))
                && notMarkedForeign(request.getHeader("Sec-Fetch-Site"))) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.TEXT_PLAIN_VALUE);
        response.getOutputStream().write("Only the studio page on this computer may call the studio.\n"
                .getBytes(StandardCharsets.US_ASCII));
    }

    /** The Host header. A foreign name that points at 127.0.0.1 (DNS rebinding) is caught here. */
    private static boolean isLocal(String host) {
        return host != null && LOCAL_HOSTS.contains(host.toLowerCase(Locale.ROOT));
    }

    /** No Origin: a local program, or a plain GET of a browser. Any port: scripts/dev.sh takes the first free one. */
    private static boolean fromLocalPage(String origin) {
        if (origin == null) {
            return true;
        }
        try {
            URI uri = new URI(origin);
            return ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme())) && isLocal(uri.getHost());
        } catch (URISyntaxException e) {
            return false;
        }
    }

    /**
     * The browser itself says whose page asks, also where it sends no Origin (an image, a link). A page of another
     * local server is "same-site", so it is refused too.
     */
    private static boolean notMarkedForeign(String site) {
        return site == null || site.equals("same-origin") || site.equals("none");
    }
}
