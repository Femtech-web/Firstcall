import { test } from "node:test";
import assert from "node:assert/strict";
import { checkTarget, isPrivate } from "../src/server/merchants/extract.ts";

test("private and embedded-private addresses are refused", () => {
  for (const ip of [
    "127.0.0.1", "10.1.2.3", "169.254.169.254", "172.16.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "224.0.0.1", "198.18.0.1",
    "::1", "::", "fd00::1", "fe80::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:169.254.169.254", "::ffff:a9fe:a9fe", "::ffff:7f00:1", "::127.0.0.1",
    "64:ff9b::a9fe:a9fe", "64:ff9b::10.0.0.1", "64:ff9b:1::1", "2002:a9fe:a9fe::1", "2001:0:4136:e378::1",
  ]) assert.equal(isPrivate(ip), true, ip);
});

test("public addresses pass", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "::ffff:8.8.8.8", "64:ff9b::808:808", "2002:808:808::1"]) assert.equal(isPrivate(ip), false, ip);
});

test("URLs that encode a private host are refused before any request", async () => {
  for (const u of ["http://[::ffff:169.254.169.254]/", "http://[::ffff:a9fe:a9fe]/", "http://2852039166/", "http://0x7f.1/", "http://localhost/", "file:///etc/passwd", "http://u:p@example.com/"]) {
    await assert.rejects(checkTarget(u), u);
  }
});
