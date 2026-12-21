// Contents of the demo repository "payments-service" (fictional company: Tessera Pay).
// `baseFiles` is the main branch before any demo PR. Each change lists the full new contents of the
// files it touches, so the seed script can commit them and Bitbucket computes the real diffs.

const JAVA = 'src/main/java/com/tesserapay/payments';

export const paths = {
  config: 'src/main/resources/application.yml',
  logback: 'src/main/resources/logback.xml',
  css: 'src/main/resources/static/css/checkout.css',
  controller: `${JAVA}/api/CheckoutController.java`,
  service: `${JAVA}/checkout/CheckoutService.java`,
  repository: `${JAVA}/checkout/CheckoutRepository.java`,
  provider: `${JAVA}/db/RetryingConnectionProvider.java`,
  logFilter: `${JAVA}/logging/RequestLogFilter.java`,
} as const;

export type RepoFiles = Record<string, string>;

export interface SeedChange {
  key: 'db-pool' | 'checkout-css' | 'request-logging';
  branch: string;
  /** May contain {{changeKey}}, the Jira key of the linked work item. */
  title: string;
  description: string;
  commitMessage: string;
  files: RepoFiles;
}

const config = (connectionTimeoutMs: number, extra = '') => `server:
  port: 8080

spring:
  application:
    name: payments-service
  datasource:
    url: \${DB_URL}
    username: \${DB_USER}
    password: \${DB_PASSWORD}
    hikari:
      pool-name: payments-pool
      maximum-pool-size: 20
      minimum-idle: 5
      connection-timeout: ${connectionTimeoutMs}
      max-lifetime: 1800000
${extra}`;

const repository = (kind: 'dataSource' | 'connections') => {
  const type = kind === 'dataSource' ? 'DataSource' : 'RetryingConnectionProvider';
  const acquire = kind === 'dataSource' ? 'dataSource.getConnection()' : 'connections.acquire()';
  const imports =
    kind === 'dataSource'
      ? 'import java.sql.Connection;\nimport java.sql.PreparedStatement;\nimport java.sql.SQLException;\nimport javax.sql.DataSource;\nimport org.springframework.stereotype.Repository;'
      : 'import com.tesserapay.payments.db.RetryingConnectionProvider;\nimport java.sql.Connection;\nimport java.sql.PreparedStatement;\nimport java.sql.SQLException;\nimport org.springframework.stereotype.Repository;';
  return `package com.tesserapay.payments.checkout;

${imports}

@Repository
public class CheckoutRepository {

    private static final String INSERT_ORDER =
            "INSERT INTO orders (id, customer_id, amount_minor, currency) VALUES (?, ?, ?, ?)";

    private final ${type} ${kind};

    public CheckoutRepository(${type} ${kind}) {
        this.${kind} = ${kind};
    }

    public void saveOrder(Order order) throws SQLException {
        try (Connection connection = ${acquire};
             PreparedStatement insert = connection.prepareStatement(INSERT_ORDER)) {
            insert.setString(1, order.id());
            insert.setString(2, order.customerId());
            insert.setLong(3, order.amountMinor());
            insert.setString(4, order.currency());
            insert.executeUpdate();
        }
    }
}
`;
};

const providerSource = `package com.tesserapay.payments.db;

import java.sql.Connection;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Hands out pooled connections and retries when a connection turns out to be stale. */
@Component
public class RetryingConnectionProvider {

    private static final int VALIDATION_SECONDS = 1;

    private final DataSource dataSource;
    private final int maxAttempts;

    public RetryingConnectionProvider(DataSource dataSource,
                                      @Value("\${payments.db.max-attempts}") int maxAttempts) {
        this.dataSource = dataSource;
        this.maxAttempts = maxAttempts;
    }

    public Connection acquire() throws SQLException {
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            Connection connection = dataSource.getConnection();
            if (connection.isValid(VALIDATION_SECONDS)) {
                return connection;
            }
        }
        throw new SQLException("No valid connection after " + maxAttempts + " attempts");
    }
}
`;

const serviceSource = `package com.tesserapay.payments.checkout;

import java.sql.SQLException;
import org.springframework.stereotype.Service;

@Service
public class CheckoutService {

    private final CheckoutRepository repository;

    public CheckoutService(CheckoutRepository repository) {
        this.repository = repository;
    }

    public Receipt placeOrder(Order order) {
        try {
            repository.saveOrder(order);
            return Receipt.accepted(order.id());
        } catch (SQLException e) {
            throw new CheckoutFailedException(order.id(), e);
        }
    }
}
`;

const controllerSource = `package com.tesserapay.payments.api;

import com.tesserapay.payments.checkout.CheckoutService;
import com.tesserapay.payments.checkout.Order;
import com.tesserapay.payments.checkout.Receipt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CheckoutController {

    private final CheckoutService checkout;

    public CheckoutController(CheckoutService checkout) {
        this.checkout = checkout;
    }

    @PostMapping("/api/checkout")
    public Receipt create(@RequestBody Order order) {
        return checkout.placeOrder(order);
    }
}
`;

const logFilter = (withDuration: boolean) => `package com.tesserapay.payments.logging;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class RequestLogFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RequestLogFilter.class);

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
${withDuration
    ? `        long startedAt = System.nanoTime();
        chain.doFilter(request, response);
        long durationMs = (System.nanoTime() - startedAt) / 1_000_000;
        log.info("{} {} -> {} in {} ms", request.getMethod(), request.getRequestURI(), response.getStatus(), durationMs);`
    : `        chain.doFilter(request, response);
        log.info("{} {} -> {}", request.getMethod(), request.getRequestURI(), response.getStatus());`}
    }
}
`;

const logback = (pattern: string) => `<configuration>
  <appender name="STDOUT" class="ch.qos.logback.core.ConsoleAppender">
    <encoder>
      <pattern>${pattern}</pattern>
    </encoder>
  </appender>
  <root level="INFO">
    <appender-ref ref="STDOUT"/>
  </root>
</configuration>
`;

const css = (color: string, radius: string) => `.checkout-form {
  max-width: 480px;
  margin: 0 auto;
}

.checkout-button {
  background: ${color};
  border-radius: ${radius};
  color: #ffffff;
  padding: 12px 24px;
}
`;

export const baseFiles: RepoFiles = {
  'README.md': `# payments-service

Checkout and payments API for Tessera Pay (a fictional company used in the DevSherlock demo).

- \`POST /api/checkout\` places an order.
- Data lives in PostgreSQL, reached through a HikariCP pool named \`payments-pool\`.
`,
  [paths.config]: config(30000),
  [paths.logback]: logback('%d{HH:mm:ss} %-5level %logger{20} - %msg%n'),
  [paths.css]: css('#0b5fff', '4px'),
  [paths.controller]: controllerSource,
  [paths.service]: serviceSource,
  [`${JAVA}/checkout/Order.java`]: `package com.tesserapay.payments.checkout;

public record Order(String id, String customerId, long amountMinor, String currency) {
}
`,
  [`${JAVA}/checkout/Receipt.java`]: `package com.tesserapay.payments.checkout;

public record Receipt(String orderId, String status) {

    public static Receipt accepted(String orderId) {
        return new Receipt(orderId, "ACCEPTED");
    }
}
`,
  [`${JAVA}/checkout/CheckoutFailedException.java`]: `package com.tesserapay.payments.checkout;

public class CheckoutFailedException extends RuntimeException {

    public CheckoutFailedException(String orderId, Throwable cause) {
        super("Checkout failed for order " + orderId, cause);
    }
}
`,
  [paths.repository]: repository('dataSource'),
  [paths.logFilter]: logFilter(false),
};

/** In merge order. The decoys land last, so recency alone would point at the wrong change. */
export const changes: SeedChange[] = [
  {
    key: 'db-pool',
    branch: 'feature/db-pool-timeout-retry',
    title: '{{changeKey}}: Reduce DB pool timeout and add retry',
    description: `Fail fast when the database is slow instead of holding checkout requests for 30 seconds.

- Lower Hikari \`connection-timeout\` from 30 s to 2 s.
- Add \`RetryingConnectionProvider\`, which checks each connection and retries up to 3 times.
- Use it in \`CheckoutRepository\`.`,
    commitMessage: '{{changeKey}}: Reduce DB pool timeout and add retry',
    files: {
      [paths.config]: config(2000, '\npayments:\n  db:\n    max-attempts: 3\n'),
      [paths.provider]: providerSource,
      [paths.repository]: repository('connections'),
    },
  },
  {
    key: 'checkout-css',
    branch: 'feature/checkout-button-style',
    title: 'Update checkout button colour and corner radius',
    description: 'Matches the refreshed brand palette. Styles only.',
    commitMessage: 'Update checkout button colour and corner radius',
    files: { [paths.css]: css('#0747a6', '8px') },
  },
  {
    key: 'request-logging',
    branch: 'feature/request-duration-logging',
    title: 'Log request duration in RequestLogFilter',
    description: 'Adds the duration in milliseconds to each request log line and prints the full date.',
    commitMessage: 'Log request duration in RequestLogFilter',
    files: {
      [paths.logFilter]: logFilter(true),
      [paths.logback]: logback('%d{yyyy-MM-dd HH:mm:ss} %-5level %logger{20} - %msg%n'),
    },
  },
];

/** The change DevSherlock should rank first. */
export const rootCauseChange: SeedChange['key'] = 'db-pool';

/** 1-based line of the first line containing `needle`; throws so the trace can't drift from the code. */
export function lineOf(content: string, needle: string): number {
  const index = content.split('\n').findIndex((line) => line.includes(needle));
  if (index < 0) throw new Error(`Seed file has no line containing: ${needle}`);
  return index + 1;
}

/** The repo after every demo PR is merged. */
export const mergedFiles: RepoFiles = changes.reduce((files, change) => ({ ...files, ...change.files }), baseFiles);
