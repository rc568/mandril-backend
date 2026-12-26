import type { RequestHandler } from 'express-serve-static-core';
import { authenticateToken, roleAuthorization } from '../middlewares';

export const authenticatedRoute: RequestHandler[] = [authenticateToken];
export const protectedRoute: RequestHandler[] = [authenticateToken, roleAuthorization(['admin', 'employee', 'customer'])];
export const userManagementAccess: RequestHandler[] = [authenticateToken, roleAuthorization(['superadmin', 'admin'])];
export const adminAccess: RequestHandler[] = [authenticateToken, roleAuthorization(['admin'])];
export const adminEmployeeAccess: RequestHandler[] = [authenticateToken, roleAuthorization(['admin', 'employee'])];
