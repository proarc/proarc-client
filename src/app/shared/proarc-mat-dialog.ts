import { Component, inject, Injectable, OnInit, signal, TemplateRef, Type } from '@angular/core';
import { MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { ComponentType } from '@angular/cdk/overlay';
import { UserSettings, UserSettingsService } from './user-settings';

@Injectable({ providedIn: 'root' })
export class ProarcMatDialog extends MatDialog {

  //settings = inject<UserSettings>(UserSettings);

  dialogPos: any = {};

  override open<T, D = any, R = any>(
    componentOrTemplateRef: ComponentType<T> | TemplateRef<T>,
    config?: MatDialogConfig<D>
  ): MatDialogRef<T, R> {


    const currentConfig = {...config};
    let componentName = '';

    if (componentOrTemplateRef instanceof Type) {
      componentName = componentOrTemplateRef.name;

      if (currentConfig.id) {
        componentName = currentConfig.id
      }

      const savedPosition = this.dialogPos?.[componentName];
      if (savedPosition) {
        currentConfig.position = {
          left: Math.min(Math.max(0,savedPosition.left), window.innerWidth - savedPosition.width) +'px', 
          top: Math.min(Math.max(0,savedPosition.top), window.innerHeight - savedPosition.height) +'px', 
        };
      }
    }

    // Voláme původní metodu open z MatDialog
    const dialogRef = super.open(componentOrTemplateRef, currentConfig);

    if (componentName) {
      dialogRef.beforeClosed().subscribe(() => {

        const dialogElement = document.getElementById(dialogRef.id);

        if (dialogElement) {
          let rect = dialogElement.getBoundingClientRect();

          // Pokud je to draggable, bereme potomek
          const ch = dialogElement.querySelector('.mat-mdc-dialog-surface');
          if (ch) {
            rect = ch.getBoundingClientRect();
          }
          this.dialogPos[componentName] = rect;
        }


      });
    }

    return dialogRef;
  }
}
