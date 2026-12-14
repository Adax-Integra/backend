import UserIdValidator from "../../Data/Validators/userId.validator.js";
import RoleModel from "../../Data/Models/role.model.js";
import UserModel from "../../Data/Models/user.model.js";
import ExternalUserModel from "../../Data/Models/externalUser.model.js";
import ExternalUserDocumentsModel from "../../Data/Models/externalUserDocuments.model.js";
import ActivityLogModel from "../../Data/Models/activityLog.model.js";
import LogActivityUseCase from "./logActivity.usecase.js";

const logActivityUseCase = new LogActivityUseCase();

function notFoundError() {
  const error = new Error("External user not found");
  error.status = 404;
  return error;
}

// Admin or internal staff deletes an external user with all of her data
class DeleteExternalUserUseCase {
  async execute(actorId, userId) {
    const validUserId = UserIdValidator.validateUserId(userId);

    const roles = await RoleModel.findRolesByUserId(validUserId);
    if (
      !roles.includes("external") ||
      roles.includes("admin") ||
      roles.includes("internal")
    ) {
      throw notFoundError();
    }

    const caseIds = await ExternalUserModel.findCaseIds(validUserId);

    await ExternalUserDocumentsModel.removeUserFiles(validUserId);
    await ActivityLogModel.deleteByUser(validUserId, caseIds);

    const deleted = await UserModel.deleteById(validUserId);
    if (!deleted) {
      throw notFoundError();
    }

    // a self-deletion is not logged: the actor no longer exists (actor FK)
    if (actorId === validUserId) {
      return { userId: deleted.user_id };
    }

    await logActivityUseCase.execute({
      actorId,
      action: "delete_external_user",
      entity: "user",
      entityId: validUserId,
      details: {},
    });

    return { userId: deleted.user_id };
  }
}

export default DeleteExternalUserUseCase;
