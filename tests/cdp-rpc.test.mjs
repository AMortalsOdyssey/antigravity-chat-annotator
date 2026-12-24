import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInjector, RPC_BINDING_NAME } from '../src/injector.mjs';

// Minimal RFC 6455 WebSocket server (zero dependencies) to test CDP injector end-to-end.
function createMockCdpServer() {
  const received = [];
  let activeSocket = null;

  function sendWsText(socket, text) {
    const payload = Buffer.from(text, 'utf8');
    let header;
    if (payload.length < 126) {
      header = Buffer.from([0x81, payload.length]);
    } else if (payload.length < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 126;
      header.writeUInt16BE(payload.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x81;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(payload.length), 2);
    }
    socket.write(Buffer.concat([header, payload]));
  }

  function decodeFrames(buf) {
    const messages = [];
    let offset = 0;
    while (offset + 2 <= buf.length) {
      const b1 = buf[offset + 1];
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let pos = offset + 2;
      if (len === 126) {
        if (pos + 2 > buf.length) break;
        len = buf.readUInt16BE(pos);
        pos += 2;
      } else if (len === 127) {
        if (pos + 8 > buf.length) break;
        len = Number(buf.readBigUInt64BE(pos));
        pos += 8;
      }
      const maskLen = masked ? 4 : 0;
      if (pos + maskLen + len > buf.length) break;
      const mask = masked ? buf.subarray(pos, pos + 4) : null;
      pos += maskLen;
      const data = Buffer.from(buf.subarray(pos, pos + len));
      if (mask) {
        for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
      }
      const opcode = buf[offset] & 0x0f;
      if (opcode === 0x01) messages.push(data.toString('utf8'));
      offset = pos + len;
    }
    return { messages, remaining: buf.subarray(offset) };
  }

  let port = 0;
  const server = http.createServer((req, res) => {
    if (req.url === '/json/list') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify([
          {
            id: 'page-1',
            type: 'page',
            title: 'Antigravity',
            url: `https://127.0.0.1:${port}/c/conv-live`,
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/page-1`,
          },
        ])
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    activeSocket = socket;
    let stash = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      stash = Buffer.concat([stash, chunk]);
      const { messages, remaining } = decodeFrames(stash);
      stash = remaining;
      for (const raw of messages) {
        const msg = JSON.parse(raw);
        received.push(msg);
        if (msg.method === 'Page.getFrameTree') {
          sendWsText(socket, JSON.stringify({ id: msg.id, result: { frameTree: { frame: { id: 'MAIN_FRAME' } } } }));
        } else if (msg.method === 'Runtime.enable') {
          sendWsText(socket, JSON.stringify({ id: msg.id, result: {} }));
          // Emit both main frame default context (10) and sub-iframe context (20)
          sendWsText(
            socket,
            JSON.stringify({
              method: 'Runtime.executionContextCreated',
              params: { context: { id: 10, auxData: { frameId: 'MAIN_FRAME', isDefault: true } } },
            })
          );
          sendWsText(
            socket,
            JSON.stringify({
              method: 'Runtime.executionContextCreated',
              params: { context: { id: 20, auxData: { frameId: 'SUB_IFRAME', isDefault: true } } },
            })
          );
        } else if (msg.method === 'Runtime.evaluate') {
          const val = msg.params.expression.includes('querySelector') ? true : undefined;
          sendWsText(socket, JSON.stringify({ id: msg.id, result: { result: { value: val } } }));
        } else {
          sendWsText(socket, JSON.stringify({ id: msg.id, result: {} }));
        }
      }
    });
  });

  return {
    received,
    emitBindingCall(executionContextId, payloadObj) {
      assert.ok(activeSocket, 'mock CDP client must be connected');
      sendWsText(
        activeSocket,
        JSON.stringify({
          method: 'Runtime.bindingCalled',
          params: {
            name: RPC_BINDING_NAME,
            payload: JSON.stringify(payloadObj),
            executionContextId,
          },
        })
      );
    },
    async listen() {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      port = server.address().port;
      return port;
    },
    async close() {
      try {
        activeSocket?.destroy();
      } catch {}
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

test('CDP injector enforces main-frame-only RPC and persists annotations end-to-end', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-annotator-cdp-'));
  const mock = createMockCdpServer();
  const prevEnvPort = process.env.AG_CDP_PORT;
  try {
    const port = await mock.listen();
    process.env.AG_CDP_PORT = String(port);

    const injector = createInjector({ dataDir: dir, log: () => {} });
    await injector.scanOnce();
    assert.equal(injector.attached.size, 1);

    // 1. Sub-iframe (contextId 20) RPC MUST be rejected fail-closed!
    mock.emitBindingCall(20, {
      id: 'evil-1',
      action: 'create',
      params: { conversationId: 'conv-live', color: 'coral', anchor: { exact: 'spoofed' } },
    });
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(injector.store.listAnnotations('conv-live').total, 0);

    // 2. Main-frame (contextId 10) RPC MUST succeed and reply via Runtime.evaluate
    mock.emitBindingCall(10, {
      id: 'good-1',
      action: 'create',
      params: {
        conversationId: 'conv-live',
        conversationTitle: '实时测试会话',
        color: 'amber',
        anchor: { exact: '主框架合法高亮' },
        comment: '验证通过',
      },
    });
    await new Promise((r) => setTimeout(r, 100));

    const saved = injector.store.listAnnotations('conv-live');
    assert.equal(saved.total, 1);
    assert.equal(saved.annotations[0].anchor.exact, '主框架合法高亮');
    assert.equal(saved.annotations[0].comments[0].body, '验证通过');

    const rpcReply = mock.received.find(
      (m) => m.method === 'Runtime.evaluate' && String(m.params?.expression || '').includes('_onRpcResponse')
    );
    assert.ok(rpcReply, 'should reply to main-frame RPC call');
    assert.equal(rpcReply.params.contextId, 10);

    // 3. Clean stop tears down injected runtime and removes binding
    await injector.stop();
    const removedBinding = mock.received.find(
      (m) => m.method === 'Runtime.removeBinding' && m.params?.name === RPC_BINDING_NAME
    );
    assert.ok(removedBinding, 'should clean up CDP binding on stop');
  } finally {
    if (prevEnvPort === undefined) delete process.env.AG_CDP_PORT;
    else process.env.AG_CDP_PORT = prevEnvPort;
    await mock.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
