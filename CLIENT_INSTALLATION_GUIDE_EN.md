# 📖 Installation & Setup Guide - Zanoun Server

## 🎯 Overview
This application is a comprehensive server management platform that connects to **SQL Server** for managing data and business operations.

---

## 📦 System Requirements

Before starting, ensure you have:

1. **SQL Server** installed and running
   - SQL Server 2019 or newer (Recommended)
   - Or SQL Server 2022 (Latest)

2. **Database** prepared and ready
   - Database must exist on the server
   - Tables will be created automatically on first connection

3. **Connection Credentials**
   - Server name or IP address
   - Database name
   - Username (e.g., `sa` or another user)
   - Password

---

## 🚀 Installation Steps

### Step 1️⃣: Run the Installer
1. Download the installer file: **`Zanoun-Server-Setup-1.1.1.exe`**
2. Double-click the file
3. Follow the installer wizard

### Step 2️⃣: Launch the Application
After installation, choose:
- ✅ Run application immediately
- Or find **Zanoun Server** shortcut on your desktop

### Step 3️⃣: Enter SQL Server Connection Details

On first launch, the **Database Connection Settings** screen will appear. Enter:

#### 📌 Server Name
Common examples:
- `localhost` or `127.0.0.1` (if SQL Server is on the same machine)
- `COMPUTER-NAME\SQLEXPRESS` (if using SQL Express)
- `192.168.1.100` (if SQL Server is on another machine)
- `SERVER.example.com` (full server name)

#### 🔢 Port Number
- Default: **1433**
- (Usually no need to change)

#### 📊 Database Name
Enter the database name you prepared:
- `ZanounDB`
- `zanoun_data`
- Or any other name

#### 👤 Username
Example: `sa` or any other SQL user

#### 🔐 Password
Enter the corresponding password for the user

#### 🔒 Authentication Type
Choose:
- **Default**: SQL Server authentication (username/password)
- **Windows**: Windows authentication (if on same domain)

---

## ✅ Test the Connection

After entering the details:

1. Click **"Test Connection"** button
2. Wait for the result:
   - ✅ **Success**: Connection established, click **"Save Settings"**
   - ❌ **Failed**: Check your credentials and try again

---

## 🎯 Troubleshooting

### ❌ Error: "Failed to connect to server"

**Solution:**
- Ensure SQL Server is running
- Verify server name and port number
- Check if firewall is blocking port 1433
- Try using `localhost` instead of server name

### ❌ Error: "Login failed for user"

**Solution:**
- Verify username spelling
- Check password (case-sensitive)
- Try using the `sa` user with its password

### ❌ Error: "Database not found"

**Solution:**
- Verify the database exists on the server
- Use SQL Server Management Studio (SSMS) to check:
  ```sql
  SELECT name FROM sys.databases;
  ```
- Create a new database if needed:
  ```sql
  CREATE DATABASE [ZanounDB];
  ```

---

## 🔧 How to Find SQL Server Connection Details

### From SQL Server Management Studio (SSMS):

1. Open SSMS
2. In the login dialog, note:
   - **Server name**: Your server name
   - **Database**: Database name (if applicable)
3. Check Object Explorer for server and database names

### From Command Line:

```cmd
sqlcmd -L
```

This will list all available SQL Servers on the network

---

## 📝 Important Notes

✅ **After Saving Settings:**
- The application will remember your connection details automatically
- You won't need to enter them again (unless you delete config files)

✅ **Security:**
- Do not share connection credentials with anyone
- Use strong passwords for SQL accounts

✅ **Performance:**
- Application is optimized for local and distributed networks
- Supports concurrent connections and caching

---

## 📞 Support

If you encounter any issues:
1. Review this guide
2. Ensure SQL Server is running
3. Contact technical support

---

**Release Date**: August 15, 2026  
**Version**: 1.1.1  
**Type**: Central Management Server
