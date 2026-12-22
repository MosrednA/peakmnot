"""The queue for runs whose check takes a while (Exact Change plays the whole round again). The player doesn't wait for
it: a run is kept in the database the moment it's in (store.py, state 'checking') and can have its name at once. This
checks them one at a time, on a thread of its own, so rounds that end together don't share the server's one core and run
out of time, and puts each on the board when it's through.

Only the ids are in memory; api.py puts whatever still waits in the database back in at the start and every hour, so a
restart or a check that broke loses nothing.
"""
import queue
import threading
import traceback


class CheckQueue:
    def __init__(self, check):
        """check(key): checks one run and stores what came of it; nothing, if that has been done."""
        self.check = check
        self.keys = queue.Queue()
        threading.Thread(target=self.work, name="checks", daemon=True).start()

    def add(self, key):
        self.keys.put(key)

    def join(self):
        """Until everything in it has been through (tests)."""
        self.keys.join()

    def work(self):
        while True:
            key = self.keys.get()
            try:
                self.check(key)
            except Exception:                       # a bug of ours, or no Node: never the player's fault, so it waits on
                traceback.print_exc()
            self.keys.task_done()
