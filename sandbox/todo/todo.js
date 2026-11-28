// A tiny todo list library. It has bugs. Can the agent find and fix them?
const todos = [];
let nextId = 1;

function addTodo(title) {
  const todo = { id: nextId++, title, done: false };
  todos.push(todo);
  return todo;
}

function completeTodo(id) {
  // BUG: uses the id as an array index instead of looking the todo up by id
  const todo = todos[id];
  if (!todo) throw new Error(`No todo with id ${id}`);
  todo.done = true;
  return todo;
}

function pendingCount() {
  // BUG: counts completed todos instead of pending ones
  return todos.filter((t) => t.done).length;
}

function reset() {
  todos.length = 0;
  nextId = 1;
}

module.exports = { addTodo, completeTodo, pendingCount, reset };
