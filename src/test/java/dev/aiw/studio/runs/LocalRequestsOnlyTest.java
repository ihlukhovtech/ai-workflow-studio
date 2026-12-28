package dev.aiw.studio.runs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assumptions.assumeThat;

import java.io.IOException;
import java.net.ConnectException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

import dev.aiw.studio.PostgresTestConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/** AC8 on the real server: raw HTTP, because Java's HTTP client does not let a test set Host. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "studio.home=target/no-studio-home")
@Import(PostgresTestConfig.class)
class LocalRequestsOnlyTest {

    @LocalServerPort int port;

    @Test
    @Tag("RUNS-INV-1")
    @DisplayName("AC8: the server does not answer on a network address of this computer")
    void networkAddressIsRefused() throws Exception {
        Optional<InetAddress> network = NetworkInterface.networkInterfaces()
                .flatMap(NetworkInterface::inetAddresses)
                .filter(address -> address.isSiteLocalAddress()).findFirst();
        assumeThat(network).as("this computer has a network address").isPresent();

        try (Socket socket = new Socket()) {
            assertThatThrownBy(() -> socket.connect(new InetSocketAddress(network.get(), port), 2_000))
                    .isInstanceOf(ConnectException.class);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"localhost:%d", "127.0.0.1:%d", "[::1]:%d", "LOCALHOST:%d", "localhost"})
    @Tag("RUNS-ERR-1")
    void localHostNameIsAnswered(String host) throws Exception {
        assertThat(status("GET", "Host: " + host.formatted(port))).isEqualTo(200);
    }

    @ParameterizedTest
    @ValueSource(strings = {"evil.example", "evil.example:8080", "localhost.evil.example", "192.168.1.5:8080", "0.0.0.0"})
    @Tag("RUNS-ERR-1")
    @DisplayName("AC8: a request for a foreign host name is refused")
    void foreignHostNameIsRefused(String host) throws Exception {
        assertThat(status("GET", "Host: " + host)).isEqualTo(403);
    }

    @Test
    @Tag("RUNS-ERR-1")
    void forwardedHostDoesNotHideAForeignHost() throws Exception {
        assertThat(status("GET", "Host: evil.example", "X-Forwarded-Host: localhost", "Forwarded: host=localhost"))
                .isEqualTo(403);
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://localhost:5173", "http://localhost:5199", "http://127.0.0.1:5173", "http://[::1]:5173"})
    @Tag("RUNS-ERR-2")
    void localOriginIsAnswered(String origin) throws Exception {
        assertThat(status("GET", "Host: localhost", "Origin: " + origin)).isEqualTo(200);
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://evil.example", "http://localhost.evil.example", "http://evil.example:5173", "null",
        "http://localhost@evil.example", "file://localhost", "not an origin", ""})
    @Tag("RUNS-ERR-2")
    @DisplayName("AC8: a request from a foreign page is refused")
    void foreignOriginIsRefused(String origin) throws Exception {
        assertThat(status("GET", "Host: localhost", "Origin: " + origin)).isEqualTo(403);
        assertThat(status("POST", "Host: localhost", "Origin: " + origin)).isEqualTo(403);
    }

    @ParameterizedTest
    @ValueSource(strings = {"cross-site", "same-site", "some-new-value", ""})
    @Tag("RUNS-ERR-3")
    @DisplayName("AC8: a request that the browser marks as another site's is refused")
    void requestMarkedAsForeignIsRefused(String site) throws Exception {
        assertThat(status("GET", "Host: localhost", "Sec-Fetch-Site: " + site)).isEqualTo(403);
    }

    @ParameterizedTest
    @ValueSource(strings = {"same-origin", "none"})
    @Tag("RUNS-ERR-3")
    void requestOfTheStudioPageOrTheAddressBarIsAnswered(String site) throws Exception {
        assertThat(status("GET", "Host: localhost", "Sec-Fetch-Site: " + site)).isEqualTo(200);
    }

    @Test
    @Tag("RUNS-ERR-2")
    @Tag("RUNS-ERR-3")
    void localProgramWithoutBrowserHeadersIsAnswered() throws Exception {
        assertThat(status("GET", "Host: localhost")).isEqualTo(200);
    }

    /** The guard stands before every address, not only before this module's. */
    @Test
    @Tag("RUNS-ERR-1")
    void otherAddressesAreGuardedToo() throws Exception {
        assertThat(status("GET", "/actuator/health", "Host: evil.example")).isEqualTo(403);
        assertThat(status("GET", "/api/hooks", "Host: evil.example")).isEqualTo(403);
    }

    private int status(String method, String... headers) throws IOException {
        boolean pathGiven = headers[0].startsWith("/");
        String path = pathGiven ? headers[0] : "/api/runs/hooks";
        StringBuilder request = new StringBuilder(method + " " + path + " HTTP/1.1\r\n");
        for (int n = pathGiven ? 1 : 0; n < headers.length; n++) {
            request.append(headers[n]).append("\r\n");
        }
        request.append("Content-Length: 0\r\nConnection: close\r\n\r\n");
        try (Socket socket = new Socket(InetAddress.getByName("127.0.0.1"), port)) {
            socket.getOutputStream().write(request.toString().getBytes(StandardCharsets.US_ASCII));
            String response = new String(socket.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            return Integer.parseInt(response.split(" ", 3)[1]);
        }
    }
}
