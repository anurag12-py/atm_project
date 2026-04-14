/*
 ================================================================
   NexBank ATM Engine — C++ Backend Core
   Reads JSON commands from stdin, writes JSON responses to stdout
   Used as a subprocess called by the Node.js server
 ================================================================
*/

#include <iostream>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include <map>
#include <ctime>
#include <iomanip>
#include <algorithm>
#include <cmath>

using namespace std;

// ── Limits ──────────────────────────────────────────────────
const double MAX_WITHDRAW  = 50000.0;
const double MAX_DEPOSIT   = 200000.0;
const double MAX_TRANSFER  = 100000.0;
const int    MAX_PIN_TRIES = 3;

// ── Helpers ─────────────────────────────────────────────────
string timestamp() {
    time_t now = time(nullptr);
    char buf[32];
    strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S", localtime(&now));
    return string(buf);
}

string escapeJson(const string& s) {
    string out;
    for (char c : s) {
        if      (c == '"')  out += "\\\"";
        else if (c == '\\') out += "\\\\";
        else if (c == '\n') out += "\\n";
        else if (c == '\r') out += "\\r";
        else                out += c;
    }
    return out;
}

string dbl(double v) {
    ostringstream o;
    o << fixed << setprecision(2) << v;
    return o.str();
}

// ── Data structures ─────────────────────────────────────────
struct Transaction {
    string type;
    double amount;
    double balanceAfter;
    string time;

    string toJson() const {
        return "{\"type\":\"" + escapeJson(type) + "\","
               "\"amount\":"  + dbl(amount) + ","
               "\"balance\":" + dbl(balanceAfter) + ","
               "\"time\":\""  + escapeJson(time) + "\"}";
    }
};

struct Account {
    string card;
    string pin;
    string name;
    double balance;
    double savings;
    bool   blocked;
    int    pinTries;
    vector<Transaction> txns;

    Account() : balance(0), savings(0), blocked(false), pinTries(0) {}
    Account(string c, string p, string n, double b, double s)
        : card(c), pin(p), name(n), balance(b), savings(s),
          blocked(false), pinTries(0) {}

    void addTxn(const string& type, double amt, double bal) {
        Transaction t;
        t.type         = type;
        t.amount       = amt;
        t.balanceAfter = bal;
        t.time         = timestamp();
        txns.push_back(t);
    }

    string toJson() const {
        string tj = "[";
        for (size_t i = txns.size(); i > 0; --i) {
            if (i < txns.size()) tj += ",";
            tj += txns[i-1].toJson();
        }
        tj += "]";
        return "{\"card\":\""     + escapeJson(card)    + "\","
               "\"name\":\""      + escapeJson(name)    + "\","
               "\"balance\":"     + dbl(balance)        + ","
               "\"savings\":"     + dbl(savings)        + ","
               "\"blocked\":"     + (blocked?"true":"false") + ","
               "\"pinTries\":"    + to_string(pinTries) + ","
               "\"transactions\":" + tj + "}";
    }
};

// ── Simple JSON parser helpers ───────────────────────────────
string jsonGet(const string& json, const string& key) {
    string search = "\"" + key + "\":";
    size_t pos = json.find(search);
    if (pos == string::npos) return "";
    pos += search.size();
    while (pos < json.size() && json[pos] == ' ') pos++;
    if (json[pos] == '"') {
        pos++;
        string val;
        while (pos < json.size() && json[pos] != '"') {
            if (json[pos] == '\\' && pos+1 < json.size()) { pos++; }
            val += json[pos++];
        }
        return val;
    }
    string val;
    while (pos < json.size() && json[pos] != ',' && json[pos] != '}') {
        val += json[pos++];
    }
    return val;
}

// ── ATM Engine ───────────────────────────────────────────────
class ATMEngine {
    map<string, Account> db;

    void seed() {
        db["1234"] = Account("1234","0000","Alex Johnson",  5420.00,  12300.50);
        db["5678"] = Account("5678","1111","Sam Rivera",    2150.75,  8900.00);
        db["9012"] = Account("9012","2222","Morgan Lee",    9800.00,  25000.00);
    }

    string ok(const string& data = "") {
        if (data.empty()) return "{\"status\":\"ok\"}";
        return "{\"status\":\"ok\"," + data + "}";
    }
    string err(const string& msg) {
        return "{\"status\":\"error\",\"message\":\"" + escapeJson(msg) + "\"}";
    }

    // ── Command handlers ────────────────────────────────────
    string cmdLogin(const string& card, const string& pin) {
        auto it = db.find(card);
        if (it == db.end())        return err("Card not recognized.");
        Account& acc = it->second;
        if (acc.blocked)           return err("Card is blocked. Contact your bank.");

        if (acc.pin != pin) {
            acc.pinTries++;
            if (acc.pinTries >= MAX_PIN_TRIES) {
                acc.blocked = true;
                return err("Too many incorrect PINs. Card blocked.");
            }
            int rem = MAX_PIN_TRIES - acc.pinTries;
            return err("Incorrect PIN. " + to_string(rem) + " attempt(s) remaining.");
        }
        acc.pinTries = 0;
        return ok("\"account\":" + acc.toJson());
    }

    string cmdBalance(const string& card) {
        auto it = db.find(card);
        if (it == db.end()) return err("Account not found.");
        return ok("\"account\":" + it->second.toJson());
    }

    string cmdWithdraw(const string& card, double amount) {
        auto it = db.find(card);
        if (it == db.end())             return err("Account not found.");
        Account& acc = it->second;
        if (amount <= 0)                return err("Invalid amount.");
        if (fmod(amount,100.0) != 0)    return err("Amount must be in multiples of Rs.100.");
        if (amount > MAX_WITHDRAW)      return err("Exceeds limit of Rs." + dbl(MAX_WITHDRAW) + ".");
        if (amount > acc.balance)       return err("Insufficient balance.");
        acc.balance -= amount;
        acc.addTxn("Withdrawal", -amount, acc.balance);
        return ok("\"account\":" + acc.toJson() +
                  ",\"withdrawn\":" + dbl(amount));
    }

    string cmdDeposit(const string& card, double amount) {
        auto it = db.find(card);
        if (it == db.end())        return err("Account not found.");
        Account& acc = it->second;
        if (amount <= 0)           return err("Invalid amount.");
        if (amount > MAX_DEPOSIT)  return err("Exceeds max deposit of Rs." + dbl(MAX_DEPOSIT) + ".");
        acc.balance += amount;
        acc.addTxn("Deposit", +amount, acc.balance);
        return ok("\"account\":" + acc.toJson() +
                  ",\"deposited\":" + dbl(amount));
    }

    string cmdTransfer(const string& fromCard, const string& toCard, double amount) {
        auto fi = db.find(fromCard);
        auto ti = db.find(toCard);
        if (fi == db.end())             return err("Source account not found.");
        if (ti == db.end())             return err("Target account not found.");
        if (fromCard == toCard)         return err("Cannot transfer to same account.");
        Account& from = fi->second;
        Account& to   = ti->second;
        if (amount <= 0)                return err("Invalid amount.");
        if (amount > MAX_TRANSFER)      return err("Exceeds transfer limit of Rs." + dbl(MAX_TRANSFER) + ".");
        if (amount > from.balance)      return err("Insufficient balance.");
        from.balance -= amount;
        to.balance   += amount;
        string ts = timestamp();
        from.addTxn("Transfer Out to " + to.name, -amount, from.balance);
        to.addTxn("Transfer In from " + from.name, +amount, to.balance);
        return ok("\"account\":" + from.toJson() +
                  ",\"transferred\":" + dbl(amount) +
                  ",\"toName\":\"" + escapeJson(to.name) + "\"");
    }

    string cmdChangePin(const string& card, const string& oldPin, const string& newPin) {
        auto it = db.find(card);
        if (it == db.end())           return err("Account not found.");
        Account& acc = it->second;
        if (acc.pin != oldPin)        return err("Current PIN is incorrect.");
        if (newPin.size() != 4)       return err("New PIN must be exactly 4 digits.");
        for (char c : newPin)
            if (!isdigit(c))          return err("PIN must contain digits only.");
        if (newPin == oldPin)         return err("New PIN cannot be same as old PIN.");
        acc.pin = newPin;
        return ok("\"message\":\"PIN changed successfully.\"");
    }

    string cmdAccounts(const string& excludeCard) {
        string list = "[";
        bool first = true;
        for (auto& p : db) {
            if (p.first == excludeCard) continue;
            if (!first) list += ",";
            list += "{\"card\":\"" + escapeJson(p.second.card) + "\","
                    "\"name\":\""  + escapeJson(p.second.name) + "\"}";
            first = false;
        }
        list += "]";
        return ok("\"accounts\":" + list);
    }

public:
    ATMEngine() { seed(); }

    string process(const string& cmd, const string& body) {
        if (cmd == "login") {
            return cmdLogin(jsonGet(body,"card"), jsonGet(body,"pin"));
        }
        if (cmd == "balance") {
            return cmdBalance(jsonGet(body,"card"));
        }
        if (cmd == "withdraw") {
            return cmdWithdraw(jsonGet(body,"card"), stod(jsonGet(body,"amount")));
        }
        if (cmd == "deposit") {
            return cmdDeposit(jsonGet(body,"card"), stod(jsonGet(body,"amount")));
        }
        if (cmd == "transfer") {
            return cmdTransfer(jsonGet(body,"from"), jsonGet(body,"to"),
                               stod(jsonGet(body,"amount")));
        }
        if (cmd == "changepin") {
            return cmdChangePin(jsonGet(body,"card"),
                                jsonGet(body,"oldPin"), jsonGet(body,"newPin"));
        }
        if (cmd == "accounts") {
            return cmdAccounts(jsonGet(body,"exclude"));
        }
        return err("Unknown command: " + cmd);
    }

    // Interactive loop: read one JSON line per request
    void run() {
        string line;
        while (getline(cin, line)) {
            if (line.empty()) continue;
            string cmd  = jsonGet(line, "cmd");
            string resp = process(cmd, line);
            cout << resp << endl;
            cout.flush();
        }
    }
};

int main() {
    ATMEngine engine;
    engine.run();
    return 0;
}
