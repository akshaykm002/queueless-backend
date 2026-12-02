import { model, Schema } from "mongoose";

const authSessionSchema = new Schema(
  {
    sessionId: {
      type: String,
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },
    currentRefreshTokenHash: {
      type: String,
      required: true,
      select: false,
    },
    previousRefreshTokenHash: {
      type: String,
      select: false,
    },
    lastRotatedAt: {
      type: Date,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
    },
    revokeReason: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    lastUsedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

authSessionSchema.index(
  { sessionId: 1 },
  { unique: true, name: "auth_session_id_unique" }
);
authSessionSchema.index(
  { userId: 1, organizationId: 1 },
  { name: "auth_session_user_organization" }
);
authSessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: "auth_session_expiry_ttl" }
);

const AuthSession = model("AuthSession", authSessionSchema);

export default AuthSession;
