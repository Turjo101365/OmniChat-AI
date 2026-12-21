const authService = require('../services/authService');

class AuthController {
  static async guest(req, res, next) {
    try {
      res.status(201).json({ success: true, data: await authService.createGuest() });
    } catch (error) {
      next(error);
    }
  }

  static async register(req, res, next) {
    try {
      const { name, email, password } = req.body || {};
      const data = await authService.register({ name, email, password, currentUser: req.user });
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async login(req, res, next) {
    try {
      const { email, password } = req.body || {};
      res.status(200).json({ success: true, data: await authService.login({ email, password }) });
    } catch (error) {
      next(error);
    }
  }

  static async me(req, res, next) {
    try {
      const row = await authService.findById(req.user.id);
      if (!row) {
        return res.status(401).json({ success: false, error: 'This account no longer exists.' });
      }
      res.status(200).json({ success: true, data: authService.publicUser(row) });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AuthController;
