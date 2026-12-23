-- Cashiers sign in only for the counter page.
alter table admin_users drop constraint admin_users_role_check;
alter table admin_users add constraint admin_users_role_check check (role in ('owner', 'staff', 'cashier'));
