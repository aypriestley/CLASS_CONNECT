export async function appendMessageAndPersist(messages, message, persist, errorMessage) {
  messages.push(message);
  try {
    if (!(await persist())) throw new Error(errorMessage || 'Your message could not be saved. Check your connection and try again.');
    return message;
  } catch (error) {
    const index = messages.indexOf(message);
    if (index >= 0) messages.splice(index, 1);
    throw error;
  }
}
