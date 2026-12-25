import { createConnection, createServer, type AddressInfo } from "node:net";
import { expect, it } from "vite-plus/test";

it("leaves a TCP socket open", async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const socket = createConnection({ host: "127.0.0.1", port });
  await new Promise<void>((resolve) => socket.once("connect", resolve));
  // Stop accepting new connections so the open TCP socket is what remains.
  server.close();
  expect(socket.destroyed).toBe(false);
});
