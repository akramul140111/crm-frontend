import 'server-only';
import http from 'node:http';
import https from 'node:https';
import { serverConfig } from './config';

export interface GatewayResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

export interface GatewayRequest {
  method: string;
  /** Path including the /api prefix and query string, e.g. /api/v1/leads?limit=25 */
  path: string;
  /** Host the browser used. The gateway resolves the tenant from it. */
  host: string;
  accessToken?: string;
  correlationId?: string | null;
  contentType?: string | null;
  body?: Buffer;
}

/**
 * Calls the API gateway with node:http rather than fetch, because fetch does not let us
 * set the Host header, and the gateway maps Host → tenant.
 */
export function gatewayRequest(req: GatewayRequest): Promise<GatewayResponse> {
  const { gatewayUrl, timeoutMs } = serverConfig();
  const client = gatewayUrl.protocol === 'https:' ? https : http;

  const headers: http.OutgoingHttpHeaders = {
    host: req.host,
    accept: 'application/json',
  };
  if (req.accessToken) headers.authorization = `Bearer ${req.accessToken}`;
  if (req.correlationId) headers['x-correlation-id'] = req.correlationId;
  if (req.body && req.body.length > 0) {
    headers['content-type'] = req.contentType ?? 'application/json';
    headers['content-length'] = req.body.length;
  }

  return new Promise((resolve, reject) => {
    const outgoing = client.request(
      {
        protocol: gatewayUrl.protocol,
        hostname: gatewayUrl.hostname,
        port: gatewayUrl.port || (gatewayUrl.protocol === 'https:' ? 443 : 80),
        method: req.method,
        path: req.path,
        headers,
        // TLS SNI and certificate checks must use the gateway's real name, not the tenant host.
        servername: gatewayUrl.hostname,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 502, headers: res.headers, body: Buffer.concat(chunks) }),
        );
        res.on('error', reject);
      },
    );
    outgoing.on('timeout', () => outgoing.destroy(new Error('Gateway request timed out')));
    outgoing.on('error', reject);
    if (req.body && req.body.length > 0) outgoing.write(req.body);
    outgoing.end();
  });
}

export function problemBody(status: number, detail: string) {
  return { type: 'about:blank', title: 'Error', status, detail };
}
