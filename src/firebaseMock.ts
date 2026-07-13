export const getFirestore = () => {
  return {
    type: 'firestore-mock'
  };
};

export const initializeFirestore = () => {
  return {
    type: 'firestore-mock'
  };
};

export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});

export const collection = (db: any, path: string) => {
  return { path };
};

export const doc = (dbOrCollection: any, pathOrId?: string, ...segments: string[]) => {
  if (!pathOrId) {
    return { path: '' };
  }
  let finalPath = '';
  if (dbOrCollection && typeof dbOrCollection.path === 'string') {
    // If first arg is a collection reference, pathOrId is the document ID
    finalPath = `${dbOrCollection.path}/${pathOrId}`;
  } else {
    // If first arg is the db connection, pathOrId is the collection and segments has document ID
    finalPath = [pathOrId, ...segments].filter(Boolean).join('/');
  }
  return { path: finalPath };
};

export const query = (ref: any, ...constraints: any[]) => {
  return ref;
};

export const where = (field: string, op: string, value: any) => {
  return { type: 'where', field, op, value };
};

export const limit = (num: number) => {
  return { type: 'limit', num };
};

export const orderBy = (field: string, direction?: string) => {
  return { type: 'orderBy', field, direction };
};

export const serverTimestamp = () => {
  return new Date().toISOString();
};

export const increment = (val: number) => {
  return { type: 'increment', value: val };
};

export const arrayUnion = (...elements: any[]) => {
  return { type: 'arrayUnion', elements };
};

export const arrayRemove = (...elements: any[]) => {
  return { type: 'arrayRemove', elements };
};

// Now we hook into window.localDBHandler or use direct REST APIs if not loaded yet!
const getLocalHandler = () => {
  return (window as any).localDBHandler || { stateMap: {} };
};

export const getDoc = async (docRef: any) => {
  try {
    const path = docRef?.path || '';
    const parts = path.split('/');
    const collectionName = parts[0];
    const id = parts[1];
    console.log(`[Vite Firestore Alias - getDoc] ${collectionName}/${id}`);
    
    const handler = getLocalHandler();
    if (handler.stateMap) {
      const items = handler.stateMap[collectionName];
      if (items) {
        const item = items.find((x: any) => String(x.id) === String(id));
        if (item) {
          return {
            exists: () => true,
            id: String(item.id),
            data: () => item
          };
        }
      }
    }
    
    const res = await fetch(`/api/${collectionName}/${id}`);
    if (res.ok) {
      const item = await res.json();
      return {
        exists: () => true,
        id: String(item.id),
        data: () => item
      };
    }
  } catch (err) {
    console.error("Error in mock getDoc:", err);
  }
  return {
    exists: () => false,
    id: '',
    data: () => null
  };
};

export const getDocs = async (queryOrColl: any) => {
  try {
    let collectionName = '';
    if (queryOrColl && queryOrColl.path) {
      collectionName = queryOrColl.path;
    } else {
      console.warn("Could not determine collection name in getDocs:", queryOrColl);
      return { docs: [], forEach: (cb: any) => {}, empty: true, size: 0 } as any;
    }

    console.log(`[Vite Firestore Alias - getDocs] ${collectionName}`);

    let items: any[] = [];
    const handler = getLocalHandler();
    if (handler.stateMap && handler.stateMap[collectionName]) {
      items = handler.stateMap[collectionName];
    } else {
      const res = await fetch(`/api/${collectionName}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          items = data;
        }
      }
    }

    const docs = items.map(item => ({
      id: String(item.id),
      ref: { path: `${collectionName}/${item.id}` },
      data: () => item,
      exists: () => true
    }));

    return {
      docs,
      forEach: (callback: any) => docs.forEach(callback),
      empty: docs.length === 0,
      size: docs.length
    } as any;
  } catch (err) {
    console.error("Error in mock getDocs:", err);
  }
  return { docs: [], forEach: (cb: any) => {}, empty: true, size: 0 } as any;
};

export const onSnapshot = (ref: any, callback: any, onError?: any) => {
  console.log(`[Vite Firestore Alias - onSnapshot]`, ref);
  
  let path = ref?.path || '';
  let isUnsubscribed = false;
  
  const triggerCallback = async () => {
    if (isUnsubscribed) return;
    try {
      if (path) {
        const parts = path.split('/');
        const collectionName = parts[0];
        const id = parts[1];
        
        if (id) {
          const handler = getLocalHandler();
          if (handler.stateMap && handler.stateMap[collectionName]) {
            const items = handler.stateMap[collectionName];
            const item = items.find((x: any) => String(x.id) === String(id));
            if (item) {
              callback({
                exists: () => true,
                id: String(item.id),
                data: () => item
              });
              return;
            }
          }
          const res = await fetch(`/api/${collectionName}/${id}`);
          if (res.ok) {
            const item = await res.json();
            callback({
              exists: () => true,
              id: String(item.id),
              data: () => item
            });
          } else {
            callback({
              exists: () => false,
              id: id,
              data: () => null
            });
          }
        } else {
          let items: any[] = [];
          const handler = getLocalHandler();
          if (handler.stateMap && handler.stateMap[collectionName]) {
            items = handler.stateMap[collectionName];
          } else {
            const res = await fetch(`/api/${collectionName}`);
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data)) items = data;
            }
          }
          callback({
            docs: items.map(item => ({
              id: String(item.id),
              data: () => item,
              exists: () => true
            }))
          });
        }
      }
    } catch (err) {
      if (onError) onError(err);
      else console.error("Error in mock onSnapshot:", err);
    }
  };
  
  triggerCallback();
  const intervalId = setInterval(triggerCallback, 5000);

  return () => {
    isUnsubscribed = true;
    clearInterval(intervalId);
  };
};

export const addDoc = async (collRef: any, data: any) => {
  try {
    const collectionName = collRef?.path || '';
    console.log(`[Vite Firestore Alias - addDoc] ${collectionName}`, data);
    const handler = getLocalHandler();
    if (handler.addItem) {
      const saved = await handler.addItem(collectionName, data);
      return { id: saved?.id || `local_${Date.now()}` };
    }
    const res = await fetch(`/api/${collectionName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.ok) {
      const saved = await res.json();
      return { id: saved.id };
    }
  } catch (err) {
    console.error("Error in mock addDoc:", err);
  }
  return { id: `local_${Date.now()}` };
};

export const updateDoc = async (docRef: any, data: any) => {
  try {
    const path = docRef?.path || '';
    const parts = path.split('/');
    const collectionName = parts[0];
    const id = parts[1];
    console.log(`[Vite Firestore Alias - updateDoc] ${collectionName}/${id}`, data);
    const handler = getLocalHandler();
    if (handler.updateItem) {
      await handler.updateItem(collectionName, id, data);
      return;
    }
    await fetch(`/api/${collectionName}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  } catch (err) {
    console.error("Error in mock updateDoc:", err);
  }
};

export const setDoc = async (docRef: any, data: any, options?: any) => {
  try {
    const path = docRef?.path || '';
    const parts = path.split('/');
    const collectionName = parts[0];
    const id = parts[1];
    console.log(`[Vite Firestore Alias - setDoc] ${collectionName}/${id}`, data);
    const handler = getLocalHandler();
    if (handler.updateItem) {
      await handler.updateItem(collectionName, id, data);
      return;
    }
    await fetch(`/api/${collectionName}/${id}`, {
      method: options?.merge ? 'PATCH' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  } catch (err) {
    console.error("Error in mock setDoc:", err);
  }
};

export const deleteDoc = async (docRef: any) => {
  try {
    const path = docRef?.path || '';
    const parts = path.split('/');
    const collectionName = parts[0];
    const id = parts[1];
    console.log(`[Vite Firestore Alias - deleteDoc] ${collectionName}/${id}`);
    const handler = getLocalHandler();
    if (handler.deleteItem) {
      await handler.deleteItem(collectionName, id);
      return;
    }
    await fetch(`/api/${collectionName}/${id}`, {
      method: 'DELETE'
    });
  } catch (err) {
    console.error("Error in mock deleteDoc:", err);
  }
};

export const runTransaction = async (db: any, updateFunction: any) => {
  console.log(`[Vite Firestore Alias - runTransaction]`);
  const transaction = {
    get: async (docRef: any) => {
      return await getDoc(docRef);
    },
    set: async (docRef: any, data: any, options?: any) => {
      await setDoc(docRef, data, options);
    },
    update: async (docRef: any, data: any) => {
      await updateDoc(docRef, data);
    },
    delete: async (docRef: any) => {
      await deleteDoc(docRef);
    }
  };
  return await updateFunction(transaction);
};

export const writeBatch = (db: any) => {
  console.log(`[Vite Firestore Alias - writeBatch]`);
  const operations: Array<() => Promise<void>> = [];
  return {
    set: (docRef: any, data: any, options?: any) => {
      operations.push(() => setDoc(docRef, data, options));
    },
    update: (docRef: any, data: any) => {
      operations.push(() => updateDoc(docRef, data));
    },
    delete: (docRef: any) => {
      operations.push(() => deleteDoc(docRef));
    },
    commit: async () => {
      for (const op of operations) {
        await op();
      }
    }
  };
};
