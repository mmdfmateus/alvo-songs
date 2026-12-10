import { TRPCError } from "@trpc/server";
import { expect, test } from "vitest";

import { testCaller } from "~/test/caller";

test("admin sees name, email, and editor status for every Google account that has signed in", async () => {
  const { db, caller } = testCaller({
    isAdmin: true,
    isEditor: false,
    userId: "admin-1",
    name: "Ada",
    email: "ada@example.com",
  });

  db.upsertUser({
    id: "bea",
    name: "Bea",
    email: "bea@example.com",
    isEditor: true,
    isAdmin: false,
  });
  db.linkGoogleAccount("bea");

  db.upsertUser({
    id: "never",
    name: "Never Signed In",
    email: "never@example.com",
    isEditor: false,
    isAdmin: false,
  });

  await expect(caller.user.list()).resolves.toEqual([
    {
      id: "admin-1",
      name: "Ada",
      email: "ada@example.com",
      isEditor: false,
    },
    {
      id: "bea",
      name: "Bea",
      email: "bea@example.com",
      isEditor: true,
    },
  ]);
});

test("anonymous caller cannot list Users", async () => {
  const { caller } = testCaller({ signedIn: false });

  await expect(caller.user.list()).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof TRPCError && error.code === "UNAUTHORIZED",
  );
});

test("signed-in non-admin cannot list Users", async () => {
  const { caller } = testCaller({ isAdmin: false, isEditor: false });

  await expect(caller.user.list()).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof TRPCError && error.code === "FORBIDDEN",
  );
});

test("admin can grant and revoke Editor without changing Admin", async () => {
  const { db, caller: admin } = testCaller({
    isAdmin: true,
    isEditor: true,
    userId: "admin-1",
  });
  db.upsertUser({
    id: "bea",
    name: "Bea",
    email: "bea@example.com",
    isEditor: false,
    isAdmin: false,
  });
  db.linkGoogleAccount("bea");

  await expect(
    admin.user.setEditor({ id: "bea", isEditor: true }),
  ).resolves.toEqual({ id: "bea", isEditor: true, isAdmin: false });

  const bea = testCaller({
    db,
    userId: "bea",
    keepStoredFlags: true,
  }).caller;
  await expect(
    bea.song.create({
      title: "Nova",
      cifraText: "Yeah, abre os céus\nNa terra como no céu",
    }),
  ).resolves.toMatchObject({ title: "Nova" });

  await expect(
    admin.user.setEditor({ id: "bea", isEditor: false }),
  ).resolves.toEqual({ id: "bea", isEditor: false, isAdmin: false });

  await expect(
    bea.song.create({ title: "Outra", cifraText: "x" }),
  ).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof TRPCError && error.code === "FORBIDDEN",
  );
});

test("admin cannot grant Editor to an account that never signed in", async () => {
  const { db, caller } = testCaller({ isAdmin: true, userId: "admin-1" });
  db.upsertUser({
    id: "never",
    name: "Never",
    email: "never@example.com",
    isEditor: false,
    isAdmin: false,
  });

  await expect(
    caller.user.setEditor({ id: "never", isEditor: true }),
  ).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof TRPCError &&
      error.code === "NOT_FOUND" &&
      error.message === "Essa conta ainda não entrou.",
  );
});

test("editor who is not an Admin cannot grant Editor", async () => {
  const { db, caller } = testCaller({
    isAdmin: false,
    isEditor: true,
    userId: "editor-1",
  });
  db.upsertUser({
    id: "bea",
    name: "Bea",
    email: "bea@example.com",
    isEditor: false,
  });
  db.linkGoogleAccount("bea");

  await expect(
    caller.user.setEditor({ id: "bea", isEditor: true }),
  ).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof TRPCError && error.code === "FORBIDDEN",
  );
});

test("editor who is not an Admin cannot list Users", async () => {
  const { caller } = testCaller({ isAdmin: false, isEditor: true });

  await expect(caller.user.list()).rejects.toSatisfy(
    (error: unknown) =>
      error instanceof TRPCError && error.code === "FORBIDDEN",
  );
});

function expectCode(code: string) {
  return (error: unknown) => error instanceof TRPCError && error.code === code;
}

function seedGoogleUser(
  db: ReturnType<typeof testCaller>["db"],
  id: string,
  flags: { isEditor: boolean; isAdmin: boolean },
) {
  db.upsertUser({
    id,
    name: id,
    email: `${id}@example.com`,
    ...flags,
  });
  db.linkGoogleAccount(id);
}

async function storedFlags(
  db: ReturnType<typeof testCaller>["db"],
  id: string,
) {
  return db.user.findUnique({
    where: { id },
    select: { isEditor: true, isAdmin: true },
  });
}

test("a user granted Editor can create and edit Songs, edit Trechos, and create and edit Artists", async () => {
  const { db, caller: admin } = testCaller({
    isAdmin: true,
    userId: "admin-1",
  });
  seedGoogleUser(db, "bea", { isEditor: false, isAdmin: false });
  const bea = testCaller({ db, userId: "bea", keepStoredFlags: true }).caller;

  await admin.user.setEditor({ id: "bea", isEditor: true });

  const song = await bea.song.create({
    title: "Nova",
    cifraText: "Yeah, abre os céus\nNa terra como no céu",
  });
  await bea.song.update({
    id: song.id,
    title: "Nova Editada",
    cifraText: "Yeah, abre os céus\nNa terra como no céu",
  });
  await expect(bea.song.byId({ id: song.id })).resolves.toMatchObject({
    title: "Nova Editada",
  });

  await bea.song.updateChunks({
    id: song.id,
    chunks: [{ text: "Primeiro trecho" }, { text: "Segundo trecho" }],
  });
  const detail = await bea.song.byId({ id: song.id });
  expect(detail?.chunks.map((chunk) => chunk.text)).toEqual([
    "Primeiro trecho",
    "Segundo trecho",
  ]);

  const artist = await bea.artist.create({ name: "Ministério Zoe" });
  await expect(
    bea.artist.update({ id: artist.id, name: "Zoe" }),
  ).resolves.toMatchObject({ id: artist.id, name: "Zoe" });
});

test("after an Admin revokes Editor, the same session is refused Song and Artist changes on the next request", async () => {
  const { db, caller: admin } = testCaller({
    isAdmin: true,
    userId: "admin-1",
  });
  seedGoogleUser(db, "bea", { isEditor: false, isAdmin: false });
  const bea = testCaller({ db, userId: "bea", keepStoredFlags: true }).caller;

  await admin.user.setEditor({ id: "bea", isEditor: true });
  const song = await bea.song.create({
    title: "Nova",
    cifraText: "Yeah, abre os céus",
  });
  const artist = await bea.artist.create({ name: "Zoe" });

  await admin.user.setEditor({ id: "bea", isEditor: false });

  await expect(
    bea.song.update({
      id: song.id,
      title: "Hack",
      cifraText: "Yeah, abre os céus",
    }),
  ).rejects.toSatisfy(expectCode("FORBIDDEN"));
  await expect(
    bea.song.updateChunks({ id: song.id, chunks: [{ text: "x" }] }),
  ).rejects.toSatisfy(expectCode("FORBIDDEN"));
  await expect(bea.artist.create({ name: "Outra" })).rejects.toSatisfy(
    expectCode("FORBIDDEN"),
  );
  await expect(
    bea.artist.update({ id: artist.id, name: "Hack" }),
  ).rejects.toSatisfy(expectCode("FORBIDDEN"));
});

test("admin can grant and revoke their own Editor and stays Admin", async () => {
  const { db, caller: admin } = testCaller({
    isAdmin: true,
    isEditor: false,
    userId: "admin-1",
  });

  await expect(
    admin.song.create({ title: "Nova", cifraText: "x" }),
  ).rejects.toSatisfy(expectCode("FORBIDDEN"));

  await expect(
    admin.user.setEditor({ id: "admin-1", isEditor: true }),
  ).resolves.toEqual({ id: "admin-1", isEditor: true, isAdmin: true });
  await expect(
    admin.song.create({ title: "Nova", cifraText: "x" }),
  ).resolves.toMatchObject({ title: "Nova" });
  await expect(storedFlags(db, "admin-1")).resolves.toEqual({
    isEditor: true,
    isAdmin: true,
  });

  await expect(
    admin.user.setEditor({ id: "admin-1", isEditor: false }),
  ).resolves.toEqual({ id: "admin-1", isEditor: false, isAdmin: true });
  await expect(storedFlags(db, "admin-1")).resolves.toEqual({
    isEditor: false,
    isAdmin: true,
  });
  await expect(
    admin.song.create({ title: "Outra", cifraText: "x" }),
  ).rejects.toSatisfy(expectCode("FORBIDDEN"));
  await expect(admin.user.list()).resolves.toMatchObject([
    { id: "admin-1", isEditor: false },
  ]);
});

test("setting Editor on another Admin never changes that Admin's isAdmin", async () => {
  const { db, caller: admin } = testCaller({
    isAdmin: true,
    userId: "admin-1",
  });
  seedGoogleUser(db, "admin-2", { isEditor: false, isAdmin: true });

  await expect(
    admin.user.setEditor({ id: "admin-2", isEditor: true }),
  ).resolves.toEqual({ id: "admin-2", isEditor: true, isAdmin: true });
  await expect(storedFlags(db, "admin-2")).resolves.toEqual({
    isEditor: true,
    isAdmin: true,
  });

  await admin.user.setEditor({ id: "admin-2", isEditor: false });
  await expect(storedFlags(db, "admin-2")).resolves.toEqual({
    isEditor: false,
    isAdmin: true,
  });
});

test("setEditor never makes a non-Admin an Admin", async () => {
  const { db, caller: admin } = testCaller({
    isAdmin: true,
    userId: "admin-1",
  });
  seedGoogleUser(db, "bea", { isEditor: false, isAdmin: false });

  await admin.user.setEditor({ id: "bea", isEditor: true });

  await expect(storedFlags(db, "bea")).resolves.toEqual({
    isEditor: true,
    isAdmin: false,
  });
});

test("anonymous caller cannot set Editor and the target is unchanged", async () => {
  const { db, caller } = testCaller({ signedIn: false });
  seedGoogleUser(db, "bea", { isEditor: false, isAdmin: false });

  await expect(
    caller.user.setEditor({ id: "bea", isEditor: true }),
  ).rejects.toSatisfy(expectCode("UNAUTHORIZED"));
  await expect(storedFlags(db, "bea")).resolves.toEqual({
    isEditor: false,
    isAdmin: false,
  });
});

test("signed-in non-Editor non-Admin cannot set Editor and the target is unchanged", async () => {
  const { db, caller } = testCaller({ isAdmin: false, isEditor: false });
  seedGoogleUser(db, "bea", { isEditor: false, isAdmin: false });

  await expect(
    caller.user.setEditor({ id: "bea", isEditor: true }),
  ).rejects.toSatisfy(expectCode("FORBIDDEN"));
  await expect(storedFlags(db, "bea")).resolves.toEqual({
    isEditor: false,
    isAdmin: false,
  });
});

test("Editor who is not an Admin cannot revoke another Editor and the target is unchanged", async () => {
  const { db, caller } = testCaller({
    isAdmin: false,
    isEditor: true,
    userId: "editor-1",
  });
  seedGoogleUser(db, "bea", { isEditor: true, isAdmin: false });

  await expect(
    caller.user.setEditor({ id: "bea", isEditor: false }),
  ).rejects.toSatisfy(expectCode("FORBIDDEN"));
  await expect(storedFlags(db, "bea")).resolves.toEqual({
    isEditor: true,
    isAdmin: false,
  });
});
