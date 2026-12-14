// Allows staff or the owner of the data to continue
export function adminInternalOnly(req, res, next) {
  // Gets the roles saved by the authentication middleware
  const roles = req.user.roles || [];

  // Checks if the user has an allowed role
  if (roles.includes('admin') || roles.includes('internal')) {
    return next();
  }

  // The user is authenticated but does not have permission
  return res.status(403).json({
    success: false,
    error: 'You do not have permission',
  });
}

// Staff, or the user acting on her own data (account self-deletion, App Store 5.1.1(v))
export function adminInternalOrOwner(req, res, next) {
  if (req.user.user_id === req.params.userId) {
    return next();
  }
  return adminInternalOnly(req, res, next);
}

// Only allows the owner of the data to continue
export function ownDataOnly(req, res, next) {
  // Checks if the requested user is the same user from the token
  const isOwner = req.user.user_id === req.params.userId;

  if (isOwner) {
    return next();
  }

  return res.status(403).json({
    success: false,
    error: 'You do not have permission',
  });
}

// G-03: Only admins can continue
export function adminOnly(req, res, next) {
  const roles = req.user.roles || [];

  if (roles.includes('admin')) {
    return next();
  }

  // The user is authenticated but is not an admin
  return res.status(403).json({
    success: false,
    error: 'You do not have permission',
  });
}