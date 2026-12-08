import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import jwt from "jsonwebtoken";
import request from "supertest";

import app from "../Source/app.js";
import RoleModel from "../Data/Models/role.model.js";
import UserModel from "../Data/Models/user.model.js";
import ExternalUserModel from "../Data/Models/externalUser.model.js";
import ExternalUserDocumentsModel from "../Data/Models/externalUserDocuments.model.js";
import ActivityLogModel from "../Data/Models/activityLog.model.js";
import AuthTokenModel from "../Data/Models/authToken.model.js";

/*
Every model that reads or writes the database is mocked,
so no real account, file or log entry is deleted.
*/

const USER_ID = "0b7a1c1e-6f0a-4b55-9a4e-2f1d7f5c9a10";
const STAFF_ID = "11111111-1111-4111-8111-111111111111";
const CASE_ID = "22222222-2222-4222-8222-222222222222";

const tokenFor = (roles) =>
  jwt.sign({ user_id: STAFF_ID, roles }, process.env.JWT_SECRET);

const deleteUser = (roles, userId = USER_ID) =>
  request(app)
    .delete(`/api/internal-users/external-users/${userId}`)
    .set("Authorization", `Bearer ${tokenFor(roles)}`);

const mockDeletion = ({
  roles = ["external"],
  deleted = { user_id: USER_ID },
} = {}) => ({
  roles: jest.spyOn(RoleModel, "findRolesByUserId").mockResolvedValue(roles),
  cases: jest
    .spyOn(ExternalUserModel, "findCaseIds")
    .mockResolvedValue([CASE_ID]),
  files: jest
    .spyOn(ExternalUserDocumentsModel, "removeUserFiles")
    .mockResolvedValue(undefined),
  logs: jest
    .spyOn(ActivityLogModel, "deleteByUser")
    .mockResolvedValue(undefined),
  user: jest.spyOn(UserModel, "deleteById").mockResolvedValue(deleted),
  log: jest.spyOn(ActivityLogModel, "create").mockResolvedValue(undefined),
});

beforeEach(() => {
  jest.spyOn(AuthTokenModel, "isActive").mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("DELETE /api/internal-users/external-users/:userId", () => {
  it("Should respond with 401 without a token", async () => {
    const response = await request(app).delete(
      `/api/internal-users/external-users/${USER_ID}`,
    );

    expect(response.statusCode).toBe(401);
  });

  it("Should respond with 403 when an external user calls it", async () => {
    const spies = mockDeletion();

    const response = await deleteUser(["external"]);

    expect(response.statusCode).toBe(403);
    expect(spies.user).not.toHaveBeenCalled();
  });

  it("Should respond with 400 when the userId is not valid", async () => {
    const spies = mockDeletion();

    const response = await deleteUser(["admin"], "not-a-uuid");

    expect(response.statusCode).toBe(400);
    expect(spies.user).not.toHaveBeenCalled();
  });

  it("Should respond with 404 when the account is not an external user", async () => {
    const spies = mockDeletion({ roles: ["internal"] });

    const response = await deleteUser(["admin"]);

    expect(response.statusCode).toBe(404);
    expect(response.body.error).toBe("External user not found");
    expect(spies.files).not.toHaveBeenCalled();
    expect(spies.user).not.toHaveBeenCalled();
  });

  it("Should respond with 404 when the user no longer exists", async () => {
    mockDeletion({ deleted: null });

    const response = await deleteUser(["admin"]);

    expect(response.statusCode).toBe(404);
  });

  it.each([["admin"], ["internal"]])(
    "Should delete the account and its data when %s calls it",
    async (role) => {
      const spies = mockDeletion();

      const response = await deleteUser([role]);

      expect(response.statusCode).toBe(200);
      expect(response.body.data).toEqual({ userId: USER_ID });
      expect(spies.files).toHaveBeenCalledWith(USER_ID);
      expect(spies.logs).toHaveBeenCalledWith(USER_ID, [CASE_ID]);
      expect(spies.user).toHaveBeenCalledWith(USER_ID);
      expect(spies.log).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: STAFF_ID,
          action: "delete_external_user",
          entity: "user",
          entityId: USER_ID,
        }),
      );
    },
  );

  it("Should respond with 500 and keep the account when the files cannot be removed", async () => {
    const spies = mockDeletion();
    spies.files.mockRejectedValue(new Error("storage down"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await deleteUser(["admin"]);

    expect(response.statusCode).toBe(500);
    expect(spies.user).not.toHaveBeenCalled();
  });
});
