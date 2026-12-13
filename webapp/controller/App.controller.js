sap.ui.define(
  [
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast"
  ],
  (Controller, JSONModel, MessageBox, MessageToast) => {
    "use strict";

    const STORAGE_KEY = "daymark.tasks.v1";
    const PRIORITIES = ["high", "medium", "low"];

    function localDateString(date = new Date()) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }

    function validateTasks(tasks) {
      if (!Array.isArray(tasks)) {
        throw new Error("The backup does not contain a task list.");
      }

      const ids = new Set();
      tasks.forEach((task) => {
        const validDate =
          typeof task?.dueDate === "string" &&
          (task.dueDate === "" ||
            (/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate) &&
              !Number.isNaN(Date.parse(`${task.dueDate}T00:00:00.000Z`)) &&
              new Date(`${task.dueDate}T00:00:00.000Z`).toISOString().slice(0, 10) ===
                task.dueDate));
        if (
          !task ||
          typeof task.id !== "string" ||
          typeof task.title !== "string" ||
          typeof task.category !== "string" ||
          !validDate ||
          typeof task.done !== "boolean" ||
          !PRIORITIES.includes(task.priority) ||
          ids.has(task.id)
        ) {
          throw new Error("The backup contains an invalid task.");
        }
        ids.add(task.id);
      });

      return tasks;
    }

    return Controller.extend("dailytracker.controller.App", {
      onInit() {
        this._filter = "today";
        this._storageReadFailed = false;
        const tasks = this._loadTasks();
        const model = new JSONModel({
          tasks,
          visibleTasks: [],
          totalCount: 0,
          overdueCount: 0,
          donePercent: 0,
          openCount: 0,
          completedCount: 0,
          saveStatus: "",
          saveError: false
        });

        this.getView().setModel(model);
        this._refreshTasks();
        this.byId("dueDateInput").setValue(localDateString());
        this.byId("dateLabel").setText(
          new Intl.DateTimeFormat(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric"
          }).format(new Date())
        );
      },

      _loadTasks() {
        let saved;
        try {
          saved = window.localStorage.getItem(STORAGE_KEY);
        } catch (error) {
          this._storageReadFailed = true;
          this._showStorageError("Saved tasks could not be read from this browser.", error);
          return [];
        }

        if (!saved) {
          return [];
        }

        try {
          const parsed = JSON.parse(saved);
          if (parsed.version !== 1) {
            throw new Error("This saved data uses an unsupported format.");
          }
          return validateTasks(parsed.tasks);
        } catch (error) {
          this._storageReadFailed = true;
          this._showStorageError(
            "Saved tasks could not be loaded. Import a valid backup to replace the damaged data.",
            error
          );
          return [];
        }
      },

      _persistTasks() {
        if (this._storageReadFailed) {
          this._setSaveError(
            "Tasks are not being saved because existing browser data could not be read. Import a valid backup to continue."
          );
          return false;
        }

        try {
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              version: 1,
              tasks: this.getView().getModel().getProperty("/tasks")
            })
          );
          this.getView().getModel().setProperty("/saveError", false);
          this.getView().getModel().setProperty("/saveStatus", "");
          return true;
        } catch (error) {
          this._setSaveError(
            "Your latest changes could not be saved in this browser. Export a backup before leaving this page."
          );
          console.error("Daymark could not save tasks to local storage.", error);
          return false;
        }
      },

      _showStorageError(message, error) {
        console.error("Daymark could not load tasks from local storage.", error);
        MessageBox.error(message);
      },

      _setSaveError(message) {
        const model = this.getView().getModel();
        model.setProperty("/saveStatus", message);
        model.setProperty("/saveError", true);
        MessageBox.error(message);
      },

      _refreshTasks() {
        const model = this.getView().getModel();
        const tasks = model.getProperty("/tasks");
        const today = localDateString();
        let visibleTasks = tasks;

        if (this._filter === "today") {
          visibleTasks = tasks.filter((task) => !task.done && task.dueDate && task.dueDate <= today);
        } else if (this._filter === "upcoming") {
          visibleTasks = tasks.filter((task) => !task.done && task.dueDate > today);
        } else if (this._filter === "completed") {
          visibleTasks = tasks.filter((task) => task.done);
        }

        model.setProperty("/visibleTasks", visibleTasks);
        const completed = tasks.filter((task) => task.done).length;
        model.setProperty("/totalCount", tasks.length);
        model.setProperty("/completedCount", completed);
        model.setProperty("/openCount", tasks.length - completed);
        model.setProperty(
          "/overdueCount",
          tasks.filter((task) => !task.done && task.dueDate && task.dueDate < today).length
        );
        model.setProperty("/donePercent", tasks.length ? Math.round((completed * 100) / tasks.length) : 0);

        // Ticking a task changes the object in place, so force the list to re-sort and regroup.
        this.byId("taskList").getBinding("items")?.refresh(true);
      },

      getTaskGroup(context) {
        const dueDate = context.getProperty("dueDate");
        const today = localDateString();
        let key;

        if (context.getProperty("done")) {
          key = "Done";
        } else if (!dueDate) {
          key = "No due date";
        } else if (dueDate < today) {
          key = "Overdue";
        } else if (dueDate === today) {
          key = "Today";
        } else {
          key = "Upcoming";
        }

        return { key, text: key };
      },

      // Earliest date first, tasks without a date last.
      compareDueDate(first, second) {
        if (first === second) {
          return 0;
        }
        if (!first || !second) {
          return first ? -1 : 1;
        }
        return first < second ? -1 : 1;
      },

      formatDueState(dueDate, done) {
        return !done && dueDate && dueDate < localDateString() ? "Error" : "None";
      },

      onAddTask() {
        const titleInput = this.byId("taskInput");
        const title = titleInput.getValue().trim();
        if (!title) {
          titleInput.setValueState("Error");
          titleInput.setValueStateText("Enter a task before adding it.");
          titleInput.focus();
          return;
        }

        titleInput.setValueState("None");
        const dateValue = this.byId("dueDateInput").getValue();
        const datePicker = this.byId("dueDateInput");
        if (dateValue && !datePicker.isValidValue()) {
          datePicker.setValueState("Error");
          datePicker.setValueStateText("Enter a valid due date.");
          datePicker.focus();
          return;
        }

        datePicker.setValueState("None");
        const task = {
          id: window.crypto?.randomUUID
            ? window.crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          title,
          category: this.byId("categoryInput").getValue().trim() || "Personal",
          dueDate: dateValue,
          priority: this.byId("priorityInput").getSelectedKey() || "medium",
          done: false,
          createdAt: new Date().toISOString()
        };

        const model = this.getView().getModel();
        model.getProperty("/tasks").unshift(task);
        model.refresh(true);
        this._refreshTasks();
        const saved = this._persistTasks();
        titleInput.setValue("");
        datePicker.setValue(localDateString());
        titleInput.focus();
        if (saved) {
          MessageToast.show("Task added");
        }
      },

      onNavChange(event) {
        this.byId("nav").to(this.byId(event.getParameter("item").getKey()));
      },

      onToggleTask() {
        this._refreshTasks();
        this._persistTasks();
      },

      onDeleteTask(event) {
        const task = event.getSource().getBindingContext().getObject();
        const model = this.getView().getModel();
        model.setProperty(
          "/tasks",
          model.getProperty("/tasks").filter((item) => item.id !== task.id)
        );
        this._refreshTasks();
        if (this._persistTasks()) {
          MessageToast.show("Task deleted");
        }
      },

      onFilterChange(event) {
        this._filter = event.getParameter("item").getKey();
        this._refreshTasks();
      },

      formatPriority(priority) {
        return ({ high: "High", medium: "Medium", low: "Low" })[priority] || "Medium";
      },

      formatPriorityState(priority) {
        return ({ high: "Error", medium: "Warning", low: "Success" })[priority] || "None";
      },

      formatTaskMeta(category, dueDate, done) {
        if (!dueDate) {
          return category || "Personal";
        }

        const due = new Date(`${dueDate}T00:00:00`);
        const formattedDate = new Intl.DateTimeFormat(undefined, {
          month: "short",
          day: "numeric"
        }).format(due);
        const dueLabel = !done && dueDate < localDateString() ? "Overdue" : "Due";
        return `${category || "Personal"}  ·  ${dueLabel} ${formattedDate}`;
      },

      onExportBackup() {
        const backup = {
          version: 1,
          exportedAt: new Date().toISOString(),
          tasks: this.getView().getModel().getProperty("/tasks")
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], {
          type: "application/json"
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `daymark-backup-${localDateString()}.json`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        MessageToast.show("Backup downloaded");
      },

      onImportBackup(event) {
        const file = event.getParameter("files")?.[0];
        if (!file) {
          return;
        }

        const reader = new FileReader();
        reader.onload = () => {
          let tasks;
          try {
            const backup = JSON.parse(String(reader.result));
            if (backup.version !== 1) {
              throw new Error("This backup uses an unsupported format.");
            }
            tasks = validateTasks(backup.tasks);
          } catch (error) {
            console.error("Daymark could not import the selected backup.", error);
            MessageBox.error(`Backup could not be imported: ${error.message}`);
            return;
          }

          MessageBox.confirm(
            "Importing this backup will replace the tasks currently saved on this device.",
            {
              title: "Replace saved tasks?",
              actions: [MessageBox.Action.CANCEL, MessageBox.Action.OK],
              onClose: (action) => {
                if (action !== MessageBox.Action.OK) {
                  return;
                }

                this._storageReadFailed = false;
                const model = this.getView().getModel();
                model.setProperty("/tasks", tasks);
                this._refreshTasks();
                if (this._persistTasks()) {
                  MessageToast.show("Backup restored");
                }
              }
            }
          );
        };
        reader.onerror = () => {
          MessageBox.error("The selected backup file could not be read.");
        };
        reader.readAsText(file);
      }
    });
  }
);
