import {createAccount} from "../server/account-handler.js";
import {store} from "../server/account-store.js";

export default createAccount(store);
