---
title: FreeRTOS下的UART封装
date: 2026-12-04
tags:
  - FreeRTOS
  - C语言
  - 串口
  - dma
description: ''
draft: false
category: FreeRTOS
---
## 1.UART程序层次
![1.png](</blog-assets/1-d7111519.png>)
可以将USART封存为很多层，这样可以在换硬件之后不需要修改用户层面的代码。
### 例子：
我要写一个发送AT命令的程序
>APP：AT_Send()
>AT_Send(){ UART_Send(); }
>UART_Send{ HAL_UART_Send(); }
>这种方法将HAL库再进行封装，当换了硬件之后就只需要修改UART_Send这个接口函数。

![2.png](</blog-assets/2-cbb99ce3.png>)

## 2. 面向对象
提供一个结构体
```c
struct UART_Revice
{
    .name
    .Init()
    .Send()    
    .Recv()
}
```

```c
struct UART_Device g_stm32_uart1 = 
{
	.name = "stm32_uart1",
	.Init = "stm32_uart.init",
	.Send = "stm32_uart_send",
}
struct UART_Device *pdev = &g_stm32_uart1;
pdev->Init();
pdev->Send();
```

## 3.面向对象封装UART_编写框架
### 3.1UART_Device.h
```c
#ifndef _UART_DEVICE_H
#define _UART_DEVICE_H
struct UART_Device
{
    char *name;
    int (*Init)(struct UART_Device *pDev, int baud, int datas, char parity, int stop);
    int (*Send)(struct UART_Device *pDev, uint8_t *datas, int len, int timeout_ms);
    int (*Recv)(struct UART_Device *pDev, int timeout_ms);
    void *priv_data;    /* 私有数据 */
};
#endif /* _UART_DEVICE_H */
```
>1.这里面使用了函数指针，Init,Send,Recv这三个都是函数指针，就是指向返回值和传入参数相同的函数。
>2.priv_data是一个私有参数，在Init,Send,Recv这三个函数中的第一个参数是自己的结构体，会在调用这个函数的时候传入自己的结构体这样就可以用结构体里面的私有参数。

### 3.2UART_Device.c
```c
static int stm32_uart_init(int baud, int datas, char parity, int stop)
{
    
}
static int stm32_uart_send(struct UART_Device *pDev, uint8_t *datas, int len, int timeout_ms)
{
	/* UART_HandleTypeDef *(pDev->priv_data)这个就是调用结构体的私有成员 */
    HAL_UART_Transmit_IT(UART_HandleTypeDef *(pDev->priv_data), datas, len, timeout_ms);
}
static int stm32_uart_recv(uint8_t *data, int timeout_ms)
{
    
}
struct UART_Device g_stm32_uart1 = {
    "stm32_uart1",
    stm32_uart_init,
    stm32_uart_send,
    stm32_uart_recv,
    &huart1,
}
struct UART_Device g_stm32_uart2 = {
    "stm32_uart2",
    stm32_uart_init,
    stm32_uart_send,
    stm32_uart_recv,
    &huart2,
}
main()
{
    struct UART_Device *p = g_stm32_uart1;
    p->Init();
    p->Send(p, "1111\r\n", 6, 100);
}
```
![3.png](</blog-assets/3-23788d85.png>)

## 4.面向对象封装UART_程序
### 4.1UART_Device.h

```c
#ifndef _UART_DEVICE_H
#define _UART_DEVICE_H

#include <stdint.h>

struct UART_Device
{
    char *name;
    int (*Init)(struct UART_Device *pDev, int baud, int datas, char parity, int stop);
    int (*Send)(struct UART_Device *pDev, uint8_t *datas, int len, int timeout_ms);
    int (*Recv)(struct UART_Device *pDev, uint8_t *datas, int timeout_ms);
    void *priv_data;    /* 私有数据 */
};

struct UART_Device *GetUARTDevice(char *name);
#endif /* _UART_DEVICE_H */
```
### 4.2UART_Device.c
```c
#include "uart_device.h"
#include "stm32f1xx_hal.h"
#include "stm32f1xx_hal_usart.h"
#include "usart.h"
#include "FreeRTOS.h"
#include "semphr.h"
#include "queue.h"
#include "string.h"

#define UART_RX_QUEUE_LEN   100

extern UART_HandleTypeDef huart1;

struct UART_Device g_stm32_uart1;

struct UART_Data{
    UART_HandleTypeDef *handle;     /* 串口句柄 */
    SemaphoreHandle_t xTxSem;       /* 信号量句柄 */
    QueueHandle_t xRxQueue;         /* 队列句柄 */
    uint8_t rxdata;                 /* 接收数据保存的位置 */
};
/**
 * @brief  UART 发送完成回调：通过信号量通知发送完成事件。
 * @param  huart  本次发送完成的 UART 句柄指针，由 HAL 传入。
 * @note   本函数按中断上下文处理，仅处理 huart1 对应的串口。
 */
void HAL_UART_TxCpltCallback(UART_HandleTypeDef *huart)    
{
    struct UART_Data *data;
    
    if(huart == &huart1)
    {
        data = g_stm32_uart1.priv_data;
        /* 释放信号量 */
        xSemaphoreGiveFromISR(data->xTxSem, NULL);
    }
}
/**
 * @brief  UART 接收完成回调：将接收的数据写入队列，再次启动数据接收。
 * @param  huart  本次接收完成的 UART 句柄指针，由 HAL 传入。
 * @note   本函数按中断上下文处理，仅处理 huart1 对应的串口。
 */
void HAL_UART_RxCpltCallback(UART_HandleTypeDef *huart)
{
    struct UART_Data *data;
    
    if(huart == &huart1)
    {
        data = g_stm32_uart1.priv_data;
        /* 写队列 */
        xQueueSendFromISR(data->xRxQueue, &data->rxdata, NULL);
        /* 再次启动数据的接收 */
        HAL_UART_Receive_IT(data->handle, &data->rxdata, 1);
    }
}
/**
 * @brief  串口初始化：创建信号量，队列，并启动首次中断接收。
 * @param  pDev    串口设备指针结构体，其私有数据及 HAL 句柄须已准备好。
 * @param  baud    波特率
 * @param  datas   数据位数
 * @param  parity  校验方式
 * @param  stop    停止位
 * @return 当前固定返回 0，尚未检查资源创建和接收启动是否成功。
 */
static int stm32_uart_init(struct UART_Device *pDev, int baud, int datas, char parity, int stop)
{
    struct UART_Data *data = pDev->priv_data;
    data->xTxSem = xSemaphoreCreateBinary();
    data->xRxQueue = xQueueCreate(UART_RX_QUEUE_LEN, 1);
    
    /* 启动第一次数据的接收 */
    HAL_UART_Receive_IT(data->handle, &data->rxdata, 1);
    
    return 0;
}
/**
 * @brief  串口发送：启动中断发送，等待信号量发送完成。
 * @param  pDev         串口设备指针结构体，其私有数据及 HAL 句柄须已准备好。
 * @param  datas        发送的数据
 * @param  len          发送长度
 * @param  timeout_ms   等待时间
 * @return 得到信号量返回0，未得到信号量返回-1
 */
static int stm32_uart_send(struct UART_Device *pDev, uint8_t *datas, int len, int timeout_ms)
{
    struct UART_Data *data = pDev->priv_data;
    /* 仅仅是触发中断而已 */
    HAL_UART_Transmit_IT(data->handle, datas, len);
    
    /* 等待发送完毕:等待某个信号量 */
    if (pdTRUE == xSemaphoreTake(data->xTxSem, timeout_ms))
        return 0;
    else
        return -1;
}
/**
 * @brief  串口接收：读取队列得到数据。
 * @param  pDev         串口设备指针结构体，其私有数据及 HAL 句柄须已准备好。
 * @param  datas        接收数据存放的位置
 * @param  timeout_ms   等待时间
 * @return 得到数据返回0，未得到数据返回-1
 */
static int stm32_uart_Recv(struct UART_Device *pDev, uint8_t *datas, int timeout_ms)
{
    struct UART_Data *data = pDev->priv_data;
    /* 读取队列得到数据，中断写队列 */
    if(pdPASS == xQueueReceive(data->xRxQueue, datas, timeout_ms))
        return 0;
    else
        return -1;
    
}
/* 私有数据结构体 */
static struct UART_Data g_stm32_uart1_data = {
    &huart1,
};
/* 串口设备结构体 */
static struct UART_Device g_stm32_uart1 = {
    "stm32_uart1",
    stm32_uart_init,
    stm32_uart_send,
    stm32_uart_Recv,
    &g_stm32_uart1_data,
};

struct UART_Device *g_uart_devs[] = {&g_stm32_uart1};
/**
 * @brief  发送结构体指针：根据传进来的name判断，返回对应结构体指针。
 * @param  name             结构体名称
 * @return 符合判断返回结构体地址，不符合返回NULL
 */
struct UART_Device *GetUARTDevice(char *name)
{
    int i = 0;
    for(i = 0; i < sizeof(g_uart_devs)/sizeof(g_uart_devs[0]); i++)
    {
        if(0 == strcmp(name, g_uart_devs[i]->name))
            return g_uart_devs[i];
    }
    return NULL;
}
```
>这里面的g_stm32_uart1_data是私有数据结构体。

```c
void StartDefaultTask(void *argument)
{
  /* USER CODE BEGIN StartDefaultTask */
  /* Infinite loop */
  char c;
  struct UART_Device *pUARTDev = GetUARTDevice("stm32_uart1");
  for(;;)
  {    

    //HAL_UART_Transmit_IT(&huart1, "abc100\r\n", 8);
    //HAL_Delay(100); 
    pUARTDev->Send(pUARTDev, "abc100\r\n", 8, 100);
    
    //while(HAL_UART_Receive(&huart1, &c, 1, 100) != HAL_OK);
    while(pUARTDev->Recv(pUARTDev, &c, 100) != 0);
    c++;
    //HAL_UART_Transmit_IT(&huart1, &c, 1);
    //HAL_Delay(1);
    pUARTDev->Send(pUARTDev, &c, 1, 1);
  }
  /* USER CODE END StartDefaultTask */
}
```

## 5.使用DMA+FreeRTOS队列+信号量
>一般在传输多个字节的时候才会开启DMA。
>HAL_UART_Receive_DMA();使用这个API就是开启DMA接收，但是需要指定接收多少个字节，接收完成就会进入接收完成中断，如果要求接收100字节，但对方只发来1字节，DMA会保持接收状态，等待剩下的99字节。

>所以在使用DMA的时候一般是：DMA+空闲中断接收不定长字符串。使用的是
>HAL_UARTEx_ReceiveToIdle_DMA()这个API，当接收完成要接收的字符就会进入接收完成中断，当没有接收完成要的接收的字符比如要求接收100字符，但是现在接收了2个字符，之后出现了一个字节的空闲时间，那么就会进入空闲中断。注意这里的接收完成中断和空闲中断使用的是同一个API：HAL_UARTEx_RxEventCallback();

## 6总结
>发送：使用HAL_UART_Transmit_IT()这个API发送完成之后就会触发发送完成中断，在发送完成中断中释放信号量，然后在用户代码中等待读取信号量。
>接收：在初始化的时候使用HAL_UART_Receive_IT()启动中断接收，数据接收完成就会进入中断，在中断中将接收到的数据放入队列，然后在用户代码中读取队列。

[GitHub仓库](https://github.com/zy15924408808-commits/UART-Module-Separation-under-FreeRTOS)