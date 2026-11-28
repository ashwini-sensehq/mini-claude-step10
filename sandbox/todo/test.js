const assert = require("node:assert");
const { addTodo, completeTodo, pendingCount, reset } = require("./todo");

reset();
addTodo("write demo");
addTodo("ship demo");
assert.strictEqual(completeTodo(1).title, "write demo", "completeTodo(1) should complete the todo with id 1");
assert.strictEqual(pendingCount(), 1, "one todo should still be pending");
console.log("all tests passed");
